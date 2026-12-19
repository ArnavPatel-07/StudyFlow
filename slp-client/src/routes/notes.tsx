import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { Search, Plus, Sparkles, FileText, Trash2, Layers, MessageCircleQuestion, Share2, Download, Users, RefreshCw } from "lucide-react";
import { api, apiErrorMessage, getStoredUser } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { timeAgo } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/notes")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: NotesPage,
});

type Note = {
  _id: string;
  title: string;
  subject: string;
  content: string;
  tags: string[];
  aiSummary: string | null;
  updatedAt: string;
  userId: string;
  ownerName?: string;
  groupId: string | null;
};

type EditorState = { noteId: string | null; title: string; content: string; subject: string };
type GroupLite = { _id: string; name: string };
type SummaryView = { noteId: string; text: string; source: string; model: string | null };
type Ack = { ok: boolean; error?: string };

const SUBJECTS = ["General", "Math", "Science", "History", "Biology", "Machine Learning", "Physics", "English", "Chemistry"];

function NotesPage() {
  const navigate = useNavigate();
  const me = getStoredUser();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [query, setQuery] = useState("");
  const [aiBusy, setAiBusy] = useState<null | "summary" | "cards" | "ask">(null);
  const [summaryView, setSummaryView] = useState<SummaryView | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [myGroups, setMyGroups] = useState<GroupLite[]>([]);
  const [live, setLive] = useState(false);
  const [peer, setPeer] = useState<string | null>(null);
  const pendingEdit = useRef<{ title?: string; content?: string }>({});
  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const peerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const activeNote = notes.find((n) => n._id === editor?.noteId) ?? null;
  const activeGroupId = activeNote?.groupId ?? null;
  const isMine = (n: Note | null) => !n || !me.id || n.userId === me.id;
  const canOwn = isMine(activeNote);

  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(query.toLowerCase()) || n.subject.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    fetchNotes();
  }, []);

  const fetchNotes = async () => {
    try {
      const res = await api.get("/notes?scope=all&limit=100"); // my notes + notes shared into my groups
      setNotes(res.data);
    } catch {
      toast.error("Failed to load notes");
    } finally {
      setLoading(false);
    }
  };

  // ---- live collaboration: when the open note is shared to a group, join its room ----
  useEffect(() => {
    const noteId = editor?.noteId;
    if (!noteId || !activeGroupId) {
      setLive(false);
      return;
    }
    const s = getSocket();
    if (!s) return;
    const join = () => s.emit("note:join", { noteId }, (ack: Ack) => setLive(Boolean(ack?.ok)));
    if (s.connected) join();
    s.on("connect", join);

    const onUpdated = (p: { noteId: string; title?: string; content?: string; by: { name: string } }) => {
      if (p.noteId !== noteId) return;
      setNotes((prev) => prev.map((n) => (n._id === noteId ? { ...n, title: p.title ?? n.title, content: p.content ?? n.content } : n)));
      setEditor((e) => (e && e.noteId === noteId ? { ...e, title: p.title ?? e.title, content: p.content ?? e.content } : e));
      setPeer(p.by.name);
      clearTimeout(peerTimer.current);
      peerTimer.current = setTimeout(() => setPeer(null), 2500);
    };
    s.on("note:updated", onUpdated);
    return () => {
      s.emit("note:leave", { noteId });
      s.off("connect", join);
      s.off("note:updated", onUpdated);
      setLive(false);
      setPeer(null);
    };
  }, [editor?.noteId, activeGroupId]);

  // push keystrokes to collaborators (batched), only for shared notes
  const liveEdit = (patch: { title?: string; content?: string }) => {
    const noteId = editor?.noteId;
    if (!noteId || !activeGroupId) return;
    setNotes((prev) => prev.map((n) => (n._id === noteId ? { ...n, ...patch } : n)));
    pendingEdit.current = { ...pendingEdit.current, ...patch };
    clearTimeout(editTimer.current);
    editTimer.current = setTimeout(() => {
      getSocket()?.emit("note:edit", { noteId, ...pendingEdit.current });
      pendingEdit.current = {};
    }, 250);
  };

  const openNote = (note: Note) => {
    setAskOpen(false);
    setAnswer(null);
    setShareOpen(false);
    setEditor({ noteId: note._id, title: note.title, content: note.content, subject: note.subject });
  };

  const openNewNote = () => {
    setAskOpen(false);
    setAnswer(null);
    setShareOpen(false);
    setEditor({ noteId: null, title: "", content: "", subject: "General" });
  };

  const dirty =
    !!editor && !!activeNote &&
    (editor.title !== activeNote.title || editor.content !== activeNote.content || editor.subject !== activeNote.subject);

  // returns true when the note is safely stored on the server
  const handleSave = async (silent = false): Promise<boolean> => {
    if (!editor) return false;
    if (!editor.title.trim()) {
      toast.error("Title is required");
      return false;
    }
    setSaving(true);
    try {
      if (editor.noteId === null) {
        const res = await api.post("/notes", { title: editor.title, content: editor.content, subject: editor.subject });
        setNotes((prev) => [res.data as Note, ...prev]);
        setEditor(null); // user picks from the list, as before
        toast.success("Note created — click it to open");
      } else {
        const res = await api.put(`/notes/${editor.noteId}`, { title: editor.title, content: editor.content, subject: editor.subject });
        const updated = res.data as Note;
        setNotes((prev) => prev.map((n) => (n._id === editor.noteId ? { ...n, ...updated } : n)));
        setEditor({ noteId: updated._id, title: updated.title, content: updated.content, subject: updated.subject });
        setSummaryView((v) => (v?.noteId === updated._id ? null : v)); // content changed: old summary is stale
        if (!silent) toast.success("Note saved");
      }
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save note"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editor?.noteId) return;
    if (!window.confirm("Delete this note?")) return;
    try {
      await api.delete(`/notes/${editor.noteId}`);
      setNotes((prev) => prev.filter((n) => n._id !== editor.noteId));
      setEditor(null);
      toast.success("Note deleted");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete note"));
    }
  };

  const ensureSaved = async () => (dirty ? handleSave(true) : true);

  // ---- AI features (the server uses the saved text, so save first) ----
  const runSummarize = async (refresh = false) => {
    if (!editor?.noteId) return;
    if (!(await ensureSaved())) return;
    const id = editor.noteId;
    setAiBusy("summary");
    try {
      const res = await api.post(`/ai/summarize/${id}${refresh ? "?refresh=true" : ""}`);
      const d = res.data as { summary: string; source: string; model: string | null };
      setSummaryView({ noteId: id, text: d.summary, source: d.source, model: d.model });
      if (d.source === "huggingface") setNotes((prev) => prev.map((n) => (n._id === id ? { ...n, aiSummary: d.summary } : n)));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not summarize this note"));
    } finally {
      setAiBusy(null);
    }
  };

  const makeCards = async () => {
    if (!editor?.noteId) return;
    if (!(await ensureSaved())) return;
    setAiBusy("cards");
    try {
      const res = await api.post(`/revision/generate/${editor.noteId}`, { count: 5 });
      const { created, source } = res.data as { created: number; source: string };
      if (created === 0) toast("This note already has all of those flashcards");
      else
        toast.success(`${created} flashcard${created === 1 ? "" : "s"} added${source === "fallback" ? " (offline mode)" : ""}`, {
          action: { label: "Revise now", onClick: () => navigate({ to: "/revision" }) },
        });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not create flashcards"));
    } finally {
      setAiBusy(null);
    }
  };

  const askAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor?.noteId || question.trim().length < 3) return;
    if (!(await ensureSaved())) return;
    setAiBusy("ask");
    setAnswer(null);
    try {
      const res = await api.post("/ai/ask", { noteId: editor.noteId, question });
      setAnswer(res.data.answer);
    } catch (err) {
      toast.error(apiErrorMessage(err, "The AI could not answer right now"));
    } finally {
      setAiBusy(null);
    }
  };

  // ---- sharing ----
  const toggleShare = async () => {
    const next = !shareOpen;
    setShareOpen(next);
    if (next) {
      try {
        const res = await api.get("/groups");
        setMyGroups(res.data);
      } catch {
        toast.error("Could not load your groups");
      }
    }
  };

  const shareTo = async (group: GroupLite) => {
    if (!editor?.noteId) return;
    try {
      const res = await api.post(`/groups/${group._id}/notes/${editor.noteId}`);
      setNotes((prev) => prev.map((n) => (n._id === editor.noteId ? { ...n, groupId: res.data.groupId } : n)));
      setShareOpen(false);
      toast.success(`Shared with ${group.name}. Members can now edit it live`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not share note"));
    }
  };

  const makePrivate = async () => {
    if (!editor?.noteId || !activeNote?.groupId) return;
    try {
      await api.delete(`/groups/${activeNote.groupId}/notes/${editor.noteId}`);
      setNotes((prev) => prev.map((n) => (n._id === editor.noteId ? { ...n, groupId: null } : n)));
      setShareOpen(false);
      toast.success("Note is private again");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update sharing"));
    }
  };

  // ---- export to Markdown ----
  const summaryText = summaryView?.noteId === editor?.noteId ? summaryView?.text : activeNote?.aiSummary;
  const exportMarkdown = () => {
    if (!editor) return;
    const md = `# ${editor.title || "Untitled"}\n\n*Subject: ${editor.subject}*\n\n${editor.content}\n${summaryText ? `\n---\n\n## AI Summary\n\n${summaryText}\n` : ""}`;
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(editor.title || "note").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "note"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const summary: SummaryView | null =
    editor?.noteId && summaryView?.noteId === editor.noteId
      ? summaryView
      : editor?.noteId && activeNote?.aiSummary
        ? { noteId: editor.noteId, text: activeNote.aiSummary, source: "cache", model: null }
        : null;

  const subjectOptions = editor && !SUBJECTS.includes(editor.subject) ? [...SUBJECTS, editor.subject] : SUBJECTS;
  const savedNote = !!editor?.noteId;
  const toolBtn = "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <AppShell>
      <div className="flex h-screen">
        <div className="w-80 border-r border-slate-200 bg-white flex flex-col">
          <div className="p-5 border-b border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-xl font-bold text-slate-900">Notes</h1>
              <button onClick={openNewNote} className="w-9 h-9 rounded-lg flex items-center justify-center text-white" style={{ background: "#6366F1" }} aria-label="New note">
                <Plus size={18} />
              </button>
            </div>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-indigo-500"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="p-5 text-center text-slate-400 text-sm">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="p-5 text-center text-slate-400 text-sm">No notes yet. Click + to create one.</div>
            ) : (
              filtered.map((n) => {
                const isActive = editor?.noteId === n._id;
                return (
                  <button
                    key={n._id}
                    onClick={() => openNote(n)}
                    className="w-full text-left px-5 py-4 border-b border-slate-100 transition-colors"
                    style={{ background: isActive ? "#EEF2FF" : "transparent" }}
                  >
                    <div className="flex items-center gap-2">
                      <FileText size={14} style={{ color: "#6366F1" }} />
                      <div className="font-medium text-slate-900 truncate text-sm">{n.title}</div>
                      {n.groupId && <Users size={12} className="flex-shrink-0" style={{ color: "#10B981" }} />}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 flex justify-between">
                      <span className="truncate">{n.subject}{!isMine(n) && n.ownerName ? ` · by ${n.ownerName}` : ""}</span>
                      <span className="flex-shrink-0 ml-2">{timeAgo(n.updatedAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
          {!editor ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
              <FileText size={48} className="mb-4 opacity-30" />
              <p className="text-sm">Select a note or create a new one</p>
              <button onClick={openNewNote} className="mt-4 px-4 py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#6366F1" }}>
                + New Note
              </button>
            </div>
          ) : (
            <>
              <div className="px-8 py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
                <input
                  value={editor.title}
                  onChange={(e) => {
                    setEditor({ ...editor, title: e.target.value });
                    liveEdit({ title: e.target.value });
                  }}
                  placeholder="Note title..."
                  className="text-xl font-bold text-slate-900 outline-none bg-transparent flex-1 min-w-0"
                />
                <div className="flex items-center gap-2 flex-shrink-0">
                  {activeGroupId && (
                    <span className="text-xs px-2 py-1 rounded-full flex items-center gap-1.5" style={{ background: live ? "#ECFDF5" : "#F1F5F9", color: live ? "#047857" : "#64748B" }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: live ? "#10B981" : "#94A3B8" }} />
                      {peer ? `${peer} is editing…` : live ? "Live" : "Connecting…"}
                    </span>
                  )}
                  <select
                    value={editor.subject}
                    onChange={(e) => setEditor({ ...editor, subject: e.target.value })}
                    disabled={!canOwn}
                    className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 outline-none disabled:opacity-60"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleSave()}
                    disabled={saving}
                    className="px-4 py-1.5 rounded-lg text-white text-sm font-medium"
                    style={{ background: "#6366F1", opacity: saving ? 0.7 : 1 }}
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                  {editor.noteId && canOwn && (
                    <button onClick={handleDelete} className="p-1.5 rounded-lg text-red-400 hover:bg-red-50" aria-label="Delete note">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              <div className="px-8 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2 relative">
                <button onClick={() => runSummarize(false)} disabled={!savedNote || aiBusy !== null} className={toolBtn} title={savedNote ? "" : "Save the note first"}>
                  <Sparkles size={14} style={{ color: "#6366F1" }} /> {aiBusy === "summary" ? "Summarizing…" : "Summarize"}
                </button>
                <button onClick={makeCards} disabled={!savedNote || aiBusy !== null} className={toolBtn} title={savedNote ? "" : "Save the note first"}>
                  <Layers size={14} style={{ color: "#10B981" }} /> {aiBusy === "cards" ? "Creating cards…" : "Make flashcards"}
                </button>
                <button onClick={() => setAskOpen((o) => !o)} disabled={!savedNote} className={toolBtn} title={savedNote ? "" : "Save the note first"}>
                  <MessageCircleQuestion size={14} style={{ color: "#F59E0B" }} /> Ask AI
                </button>
                {canOwn && (
                  <button onClick={toggleShare} disabled={!savedNote} className={toolBtn} title={savedNote ? "" : "Save the note first"}>
                    <Share2 size={14} style={{ color: "#06B6D4" }} /> {activeGroupId ? "Sharing" : "Share"}
                  </button>
                )}
                <button onClick={exportMarkdown} className={toolBtn}>
                  <Download size={14} /> Export .md
                </button>
                {!savedNote && <span className="text-xs text-slate-400 ml-1">Save the note to unlock AI and sharing</span>}

                {shareOpen && (
                  <div className="absolute left-8 top-full mt-1 w-72 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-2">
                    <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Share with a study group</div>
                    {myGroups.length === 0 ? (
                      <div className="px-3 py-3 text-sm text-slate-500">You are not in any group yet. Create one in Study Groups.</div>
                    ) : (
                      myGroups.map((g) => (
                        <button key={g._id} onClick={() => shareTo(g)} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-slate-50 flex items-center gap-2" style={{ fontWeight: g._id === activeGroupId ? 600 : 400 }}>
                          <Users size={14} style={{ color: "#6366F1" }} /> {g.name}
                          {g._id === activeGroupId && <span className="ml-auto text-xs text-emerald-600">shared</span>}
                        </button>
                      ))
                    )}
                    {activeGroupId && (
                      <button onClick={makePrivate} className="w-full text-left px-3 py-2 mt-1 rounded-lg text-sm text-red-600 hover:bg-red-50 border-t border-slate-100">
                        Make private again
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 p-8 overflow-y-auto flex flex-col gap-4">
                <textarea
                  key={editor.noteId ?? "new"}
                  value={editor.content}
                  onChange={(e) => {
                    setEditor({ ...editor, content: e.target.value });
                    liveEdit({ content: e.target.value });
                  }}
                  placeholder="Start writing your note..."
                  className="w-full flex-1 min-h-96 bg-white border border-slate-200 rounded-2xl p-6 text-slate-800 leading-relaxed outline-none focus:border-indigo-500 resize-none"
                />

                {askOpen && savedNote && (
                  <div className="p-4 rounded-xl border bg-white" style={{ borderColor: "#FDE68A" }}>
                    <form onSubmit={askAI} className="flex gap-2">
                      <input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Ask a question about this note…"
                        maxLength={500}
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                      />
                      <button type="submit" disabled={aiBusy === "ask" || question.trim().length < 3} className="px-4 rounded-lg text-white text-sm font-medium disabled:opacity-50" style={{ background: "#F59E0B" }}>
                        {aiBusy === "ask" ? "Thinking…" : "Ask"}
                      </button>
                    </form>
                    {answer && <p className="mt-3 text-sm text-slate-700 whitespace-pre-line">{answer}</p>}
                  </div>
                )}

                {summary && (
                  <div className="p-4 rounded-xl border" style={{ background: "#FEFCE8", borderColor: "#FDE68A" }}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Sparkles size={16} style={{ color: "#6366F1" }} />
                        <span className="font-semibold text-slate-800 text-sm">AI Summary</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-amber-200 text-slate-500">
                          {summary.source === "fallback" ? "Offline summary (AI model not connected)" : summary.model ? `AI · ${summary.model}` : "AI"}
                        </span>
                      </div>
                      <button onClick={() => runSummarize(true)} disabled={aiBusy !== null} className="text-xs flex items-center gap-1 text-slate-500 hover:text-slate-800 disabled:opacity-50">
                        <RefreshCw size={12} /> Regenerate
                      </button>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-line">{summary.text}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
