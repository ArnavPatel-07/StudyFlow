import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useCallback, useEffect, useRef, useState } from "react";
import { Users, Plus, LogIn, Send, Copy, MessageSquare, FileText, Crown, LogOut, Trash2, Wifi } from "lucide-react";
import { api, apiErrorMessage, getStoredUser } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { timeAgo } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/groups")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: GroupsPage,
});

type Group = { _id: string; name: string; description: string; joinCode: string; ownerId: string; memberCount: number; role: "owner" | "member" };
type Member = { id: string; name: string; role: "owner" | "member"; joinedAt: string };
type Msg = { _id: string; groupId?: string; userId: string; userName: string; text: string; createdAt: string };
type SharedNote = { _id: string; title: string; subject: string; updatedAt: string; ownerName?: string };
type Online = { id: string; name: string };
type Ack = { ok: boolean; error?: string };

function GroupsPage() {
  const me = getStoredUser();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [notes, setNotes] = useState<SharedNote[]>([]);
  const [online, setOnline] = useState<Online[]>([]);
  const [tab, setTab] = useState<"chat" | "notes" | "members">("chat");
  const [loading, setLoading] = useState(true);
  const [createName, setCreateName] = useState("");
  const [createDesc, setCreateDesc] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [text, setText] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const selected = groups.find((g) => g._id === selectedId) ?? null;

  const loadGroups = useCallback(async (selectId?: string) => {
    try {
      const res = await api.get("/groups");
      setGroups(res.data);
      setSelectedId((cur) => selectId ?? (cur && res.data.some((g: Group) => g._id === cur) ? cur : res.data[0]?._id ?? null));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load groups"));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const [d, m, n] = await Promise.allSettled([
      api.get(`/groups/${id}`),
      api.get(`/groups/${id}/messages`),
      api.get(`/groups/${id}/notes`),
    ]);
    if (d.status === "fulfilled") {
      setMembers(d.value.data.members);
      setGroups((prev) => prev.map((g) => (g._id === id ? { ...g, memberCount: d.value.data.memberCount } : g)));
    }
    if (m.status === "fulfilled") setMessages(m.value.data);
    if (n.status === "fulfilled") setNotes(n.value.data);
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  // switch group: load data and join its live room
  useEffect(() => {
    if (!selectedId) return;
    setOnline([]);
    setMessages([]);
    loadDetail(selectedId);

    const s = getSocket();
    if (!s) return;
    const join = () => s.emit("group:join", { groupId: selectedId });
    if (s.connected) join();
    s.on("connect", join); // re-join after a dropped connection

    const onMsg = (m: Msg) => {
      if (m.groupId !== selectedId) return;
      setMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
    };
    const onPresence = (p: { groupId: string; online: Online[] }) => {
      if (p.groupId === selectedId) setOnline(p.online);
    };
    const onMemberChange = (p: { groupId: string }) => {
      if (p.groupId === selectedId) loadDetail(selectedId);
    };
    const onNoteShared = (p: { groupId: string; note: { title: string; ownerName?: string } }) => {
      if (p.groupId !== selectedId) return;
      loadDetail(selectedId);
      toast(`${p.note.ownerName ?? "Someone"} shared “${p.note.title}”`);
    };
    const onDeleted = (p: { groupId: string }) => {
      if (p.groupId !== selectedId) return;
      toast("This group was deleted by its owner");
      setSelectedId(null);
      loadGroups();
    };

    s.on("group:message", onMsg);
    s.on("group:presence", onPresence);
    s.on("group:member-joined", onMemberChange);
    s.on("group:member-left", onMemberChange);
    s.on("group:note-shared", onNoteShared);
    s.on("group:deleted", onDeleted);
    return () => {
      s.emit("group:leave", { groupId: selectedId });
      s.off("connect", join);
      s.off("group:message", onMsg);
      s.off("group:presence", onPresence);
      s.off("group:member-joined", onMemberChange);
      s.off("group:member-left", onMemberChange);
      s.off("group:note-shared", onNoteShared);
      s.off("group:deleted", onDeleted);
    };
  }, [selectedId, loadDetail, loadGroups]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, tab]);

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post("/groups", { name: createName, description: createDesc });
      toast.success("Group created. Share the code with friends");
      setCreateName("");
      setCreateDesc("");
      setShowCreate(false);
      await loadGroups(res.data._id);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not create group"));
    }
  };

  const joinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post("/groups/join", { code: joinCode });
      toast.success(res.message || "Joined group");
      setJoinCode("");
      await loadGroups(res.data._id);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not join group"));
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || !selectedId) return;
    setText("");
    const s = getSocket();
    if (s?.connected) {
      s.emit("group:message", { groupId: selectedId, text: t }, (ack: Ack) => {
        if (!ack?.ok) {
          toast.error(ack?.error || "Message not sent");
          setText(t);
        }
      });
      return;
    }
    // offline fallback: send over HTTP
    try {
      const res = await api.post(`/groups/${selectedId}/messages`, { text: t });
      setMessages((prev) => (prev.some((x) => x._id === res.data._id) ? prev : [...prev, res.data]));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Message not sent"));
      setText(t);
    }
  };

  const copyCode = async () => {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(selected.joinCode);
      toast.success("Join code copied");
    } catch {
      toast(`Join code: ${selected.joinCode}`);
    }
  };

  const leaveOrDelete = async () => {
    if (!selected) return;
    const owner = selected.role === "owner";
    if (!window.confirm(owner ? `Delete “${selected.name}” for everyone? Shared notes become private again.` : `Leave “${selected.name}”?`)) return;
    try {
      if (owner) await api.delete(`/groups/${selected._id}`);
      else await api.post(`/groups/${selected._id}/leave`);
      toast.success(owner ? "Group deleted" : "You left the group");
      setSelectedId(null);
      await loadGroups();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Action failed"));
    }
  };

  const inputCls = "w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm";

  return (
    <AppShell>
      <div className="flex h-screen">
        <div className="w-80 border-r border-slate-200 bg-white flex flex-col">
          <div className="p-5 border-b border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-xl font-bold text-slate-900">Study Groups</h1>
              <button onClick={() => setShowCreate((s) => !s)} className="w-9 h-9 rounded-lg flex items-center justify-center text-white" style={{ background: "#6366F1" }} aria-label="Create group">
                <Plus size={18} />
              </button>
            </div>
            {showCreate && (
              <form onSubmit={createGroup} className="space-y-2 mb-4">
                <input value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="Group name" maxLength={80} className={inputCls} />
                <input value={createDesc} onChange={(e) => setCreateDesc(e.target.value)} placeholder="What will you study? (optional)" maxLength={300} className={inputCls} />
                <button type="submit" className="w-full py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#6366F1" }}>Create group</button>
              </form>
            )}
            <form onSubmit={joinGroup} className="flex gap-2">
              <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Join code" maxLength={6} className={`${inputCls} uppercase tracking-widest`} />
              <button type="submit" disabled={joinCode.length !== 6} className="px-3 rounded-lg text-sm font-medium flex items-center gap-1 disabled:opacity-50" style={{ background: "#EEF2FF", color: "#6366F1", border: "1px solid #C7D2FE" }}>
                <LogIn size={14} /> Join
              </button>
            </form>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="p-5 text-center text-slate-400 text-sm">Loading...</div>
            ) : groups.length === 0 ? (
              <div className="p-5 text-center text-slate-400 text-sm">No groups yet. Create one or join with a code.</div>
            ) : (
              groups.map((g) => (
                <button
                  key={g._id}
                  onClick={() => { setSelectedId(g._id); setTab("chat"); }}
                  className="w-full text-left px-5 py-4 border-b border-slate-100"
                  style={{ background: g._id === selectedId ? "#EEF2FF" : "transparent" }}
                >
                  <div className="flex items-center gap-2">
                    <Users size={14} style={{ color: "#6366F1" }} />
                    <div className="font-medium text-slate-900 truncate text-sm">{g.name}</div>
                    {g.role === "owner" && <Crown size={12} style={{ color: "#F59E0B" }} />}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{g.memberCount} member{g.memberCount === 1 ? "" : "s"}</div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 px-6 text-center">
              <Users size={48} className="mb-4 opacity-30" />
              <p className="text-sm">Select a group, or create one and invite classmates with its code</p>
            </div>
          ) : (
            <>
              <div className="px-8 py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-slate-900 truncate">{selected.name}</h2>
                  <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5">
                    <span>{selected.description || "Study together"}</span>
                    <span className="flex items-center gap-1" style={{ color: online.length ? "#10B981" : "#94A3B8" }}>
                      <Wifi size={12} /> {online.length} online
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={copyCode} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-mono tracking-widest border border-slate-200 hover:bg-slate-50" title="Copy join code">
                    {selected.joinCode} <Copy size={13} />
                  </button>
                  <button onClick={leaveOrDelete} className="p-2 rounded-lg text-red-400 hover:bg-red-50" title={selected.role === "owner" ? "Delete group" : "Leave group"}>
                    {selected.role === "owner" ? <Trash2 size={16} /> : <LogOut size={16} />}
                  </button>
                </div>
              </div>

              <div className="px-8 pt-3 bg-white border-b border-slate-200 flex gap-1">
                {([["chat", "Chat", MessageSquare], ["notes", `Shared notes (${notes.length})`, FileText], ["members", `Members (${members.length})`, Users]] as const).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className="px-4 py-2 text-sm font-medium flex items-center gap-2 border-b-2"
                    style={{ borderColor: tab === key ? "#6366F1" : "transparent", color: tab === key ? "#6366F1" : "#64748B" }}
                  >
                    <Icon size={14} /> {label}
                  </button>
                ))}
              </div>

              {tab === "chat" && (
                <>
                  <div className="flex-1 overflow-y-auto px-8 py-5 space-y-3">
                    {messages.length === 0 && <div className="text-center text-slate-400 text-sm py-10">No messages yet. Say hi 👋</div>}
                    {messages.map((m) => {
                      const mine = m.userId === me.id;
                      return (
                        <div key={m._id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div className="max-w-[70%]">
                            {!mine && <div className="text-xs text-slate-500 mb-0.5 ml-1">{m.userName}</div>}
                            <div className="px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words" style={{ background: mine ? "#6366F1" : "white", color: mine ? "white" : "#0F172A", border: mine ? "none" : "1px solid #E2E8F0" }}>
                              {m.text}
                            </div>
                            <div className={`text-[10px] text-slate-400 mt-0.5 ${mine ? "text-right mr-1" : "ml-1"}`}>{timeAgo(m.createdAt)}</div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={bottomRef} />
                  </div>
                  <form onSubmit={send} className="px-8 py-4 bg-white border-t border-slate-200 flex gap-3">
                    <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message your group..." maxLength={2000} className={inputCls} />
                    <button type="submit" disabled={!text.trim()} className="px-4 rounded-lg text-white flex items-center gap-2 text-sm font-medium disabled:opacity-50" style={{ background: "#6366F1" }}>
                      <Send size={15} /> Send
                    </button>
                  </form>
                </>
              )}

              {tab === "notes" && (
                <div className="flex-1 overflow-y-auto px-8 py-6">
                  {notes.length === 0 ? (
                    <div className="text-center text-slate-400 text-sm py-10">
                      Nothing shared yet. Open one of your notes and use <b>Share</b> to add it here.
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                      {notes.map((n) => (
                        <div key={n._id} className="flex items-center justify-between px-5 py-4">
                          <div>
                            <div className="font-medium text-slate-900">{n.title}</div>
                            <div className="text-xs text-slate-500">{n.subject} · by {n.ownerName ?? "someone"} · updated {timeAgo(n.updatedAt)}</div>
                          </div>
                          <Link to="/notes" className="text-sm font-medium" style={{ color: "#6366F1" }}>Open in Notes →</Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === "members" && (
                <div className="flex-1 overflow-y-auto px-8 py-6">
                  <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                    {members.map((m) => {
                      const isOnline = online.some((o) => o.id === m.id);
                      return (
                        <div key={m.id} className="flex items-center justify-between px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-sm" style={{ background: "#6366F1" }}>
                              {(m.name || "?").charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-slate-900 flex items-center gap-2">
                                {m.name} {m.id === me.id && <span className="text-xs text-slate-400">(you)</span>}
                                {m.role === "owner" && <Crown size={12} style={{ color: "#F59E0B" }} />}
                              </div>
                              <div className="text-xs text-slate-500 capitalize">{m.role}</div>
                            </div>
                          </div>
                          <span className="text-xs flex items-center gap-1.5" style={{ color: isOnline ? "#10B981" : "#94A3B8" }}>
                            <span className="w-2 h-2 rounded-full" style={{ background: isOnline ? "#10B981" : "#CBD5E1" }} />
                            {isOnline ? "Online" : "Offline"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
