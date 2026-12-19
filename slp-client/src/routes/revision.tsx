import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layers, Sparkles, Trash2, Plus, PartyPopper, RotateCcw, FileText } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/revision")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: RevisionPage,
});

type Card = {
  _id: string;
  front: string;
  back: string;
  subject: string;
  interval: number;
  repetitions: number;
  dueDate: string;
  source: string;
};

type Stats = { total: number; due: number; new: number; learning: number; mature: number };

const RATINGS = [
  { label: "Again", quality: 1, key: "1", color: "#EF4444", hint: "Forgot it" },
  { label: "Hard", quality: 3, key: "2", color: "#F59E0B", hint: "Barely recalled" },
  { label: "Good", quality: 4, key: "3", color: "#10B981", hint: "Recalled" },
  { label: "Easy", quality: 5, key: "4", color: "#3B82F6", hint: "Instant" },
] as const;

function RevisionPage() {
  const [tab, setTab] = useState<"review" | "cards">("review");
  const [queue, setQueue] = useState<Card[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [rating, setRating] = useState(false);
  const [session, setSession] = useState({ reviewed: 0, correct: 0 });
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ front: "", back: "", subject: "General" });
  const ratingRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const [due, st] = await Promise.all([api.get("/revision/due?limit=20"), api.get("/revision/stats")]);
      setQueue(due.data.cards);
      setDueCount(due.data.dueCount);
      setStats(st.data);
      setIdx(0);
      setFlipped(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load flashcards"));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const res = await api.get("/revision/cards");
      setAllCards(res.data);
    } catch {
      toast.error("Failed to load cards");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (tab === "cards") loadAll();
  }, [tab, loadAll]);

  const current = queue[idx];
  const finished = !loading && queue.length > 0 && idx >= queue.length;

  const rate = useCallback(
    async (quality: number) => {
      const card = queue[idx];
      if (!card || ratingRef.current) return;
      ratingRef.current = true;
      setRating(true);
      try {
        const res = await api.post(`/revision/cards/${card._id}/review`, { quality });
        const days = res.data.nextReviewInDays;
        toast.success(`Next review in ${days} day${days === 1 ? "" : "s"}`, { duration: 1500 });
        setSession((s) => ({ reviewed: s.reviewed + 1, correct: s.correct + (quality >= 3 ? 1 : 0) }));
        setIdx((i) => i + 1);
        setFlipped(false);
      } catch (err) {
        toast.error(apiErrorMessage(err, "Could not save your review"));
      } finally {
        ratingRef.current = false;
        setRating(false);
      }
    },
    [queue, idx],
  );

  // keyboard: Space = flip, 1-4 = rate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return;
      if (tab !== "review" || !current) return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        const r = RATINGS.find((x) => x.key === e.key);
        if (r) rate(r.quality);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, current, flipped, rate]);

  const addCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.front.trim() || !draft.back.trim()) {
      toast.error("Fill in both sides of the card");
      return;
    }
    try {
      await api.post("/revision/cards", draft);
      toast.success("Flashcard added");
      setDraft({ front: "", back: "", subject: draft.subject });
      setShowAdd(false);
      await Promise.all([load(), tab === "cards" ? loadAll() : Promise.resolve()]);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not add card"));
    }
  };

  const deleteCard = async (id: string) => {
    try {
      await api.delete(`/revision/cards/${id}`);
      setAllCards((prev) => prev.filter((c) => c._id !== id));
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not delete card"));
    }
  };

  const accuracy = useMemo(
    () => (session.reviewed ? Math.round((session.correct / session.reviewed) * 100) : 0),
    [session],
  );
  const progressPct = queue.length ? Math.round((Math.min(idx, queue.length) / queue.length) * 100) : 0;

  const statTiles = [
    { label: "Due now", value: stats?.due ?? 0, color: "#EF4444" },
    { label: "New", value: stats?.new ?? 0, color: "#6366F1" },
    { label: "Learning", value: stats?.learning ?? 0, color: "#F59E0B" },
    { label: "Mastered", value: stats?.mature ?? 0, color: "#10B981" },
  ];

  return (
    <AppShell>
      <div
        className="relative overflow-hidden text-white px-10 py-10"
        style={{ background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 60%, #06B6D4 100%)" }}
      >
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-indigo-100">
            <Layers size={14} /> Smart Revision
          </div>
          <h1 className="mt-2 text-3xl font-bold">Spaced repetition flashcards</h1>
          <p className="mt-2 text-indigo-100 max-w-xl">
            Each card comes back right before you would forget it. Answers you know well return after longer and longer gaps.
          </p>
        </div>
      </div>

      <div className="px-10 py-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statTiles.map((s) => (
            <div key={s.label} className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="text-sm text-slate-500">{s.label}</div>
              <div className="mt-2 text-3xl font-bold" style={{ color: s.color }}>
                {loading ? "…" : s.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1">
            {(["review", "cards"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="px-4 py-1.5 rounded-lg text-sm font-medium"
                style={{ background: tab === t ? "#6366F1" : "transparent", color: tab === t ? "white" : "#475569" }}
              >
                {t === "review" ? "Review" : "All cards"}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowAdd((s) => !s)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
            style={{ background: "#EEF2FF", color: "#6366F1", border: "1px solid #C7D2FE" }}
          >
            <Plus size={15} /> Add card
          </button>
        </div>

        {showAdd && (
          <form onSubmit={addCard} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <input
              value={draft.front}
              onChange={(e) => setDraft({ ...draft, front: e.target.value })}
              placeholder="Question (front)"
              maxLength={500}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
            />
            <textarea
              value={draft.back}
              onChange={(e) => setDraft({ ...draft, back: e.target.value })}
              placeholder="Answer (back)"
              rows={3}
              maxLength={1500}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm resize-none"
            />
            <div className="flex gap-3">
              <input
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                placeholder="Subject"
                className="flex-1 px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
              />
              <button type="submit" className="px-5 py-2.5 rounded-lg text-white text-sm font-medium" style={{ background: "#6366F1" }}>
                Save card
              </button>
            </div>
          </form>
        )}

        {tab === "review" && (
          <div className="max-w-2xl mx-auto">
            {loading ? (
              <div className="text-center text-slate-400 py-20">Loading cards...</div>
            ) : (stats?.total ?? 0) === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <Sparkles size={36} className="mx-auto mb-3" style={{ color: "#6366F1" }} />
                <h2 className="text-lg font-semibold text-slate-900">No flashcards yet</h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  Open any note and press “Make flashcards”. The AI will turn it into questions for you.
                </p>
                <Link to="/notes" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#6366F1" }}>
                  <FileText size={15} /> Go to notes
                </Link>
              </div>
            ) : queue.length === 0 || finished ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <PartyPopper size={40} className="mx-auto mb-3" style={{ color: "#10B981" }} />
                <h2 className="text-xl font-bold text-slate-900">
                  {finished ? "Session complete!" : "You're all caught up"}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {session.reviewed > 0
                    ? `You reviewed ${session.reviewed} card${session.reviewed === 1 ? "" : "s"} with ${accuracy}% recalled.`
                    : "No cards are due right now. Come back later or add more notes."}
                </p>
                {dueCount > queue.length && finished && (
                  <button
                    onClick={load}
                    className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium"
                    style={{ background: "#6366F1" }}
                  >
                    <RotateCcw size={15} /> {dueCount - queue.length} more due. Continue
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>Card {idx + 1} of {queue.length}</span>
                  <span>{current?.subject}</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden mb-5">
                  <div className="h-full rounded-full transition-all" style={{ width: `${progressPct}%`, background: "#6366F1" }} />
                </div>

                <button
                  onClick={() => setFlipped((f) => !f)}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-10 min-h-[260px] flex flex-col items-center justify-center text-center shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="text-xs uppercase tracking-widest mb-4" style={{ color: flipped ? "#10B981" : "#6366F1" }}>
                    {flipped ? "Answer" : "Question"}
                  </div>
                  <div className="text-xl font-semibold text-slate-900 whitespace-pre-line">
                    {flipped ? current?.back : current?.front}
                  </div>
                  {!flipped && <div className="mt-6 text-xs text-slate-400">Click or press Space to reveal the answer</div>}
                </button>

                {flipped ? (
                  <div className="grid grid-cols-4 gap-3 mt-5">
                    {RATINGS.map((r) => (
                      <button
                        key={r.label}
                        onClick={() => rate(r.quality)}
                        disabled={rating}
                        className="py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
                        style={{ background: r.color }}
                      >
                        {r.label}
                        <span className="block text-[11px] font-normal opacity-80">{r.hint} · {r.key}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    onClick={() => setFlipped(true)}
                    className="w-full mt-5 py-3 rounded-xl text-white font-semibold"
                    style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)" }}
                  >
                    Show answer
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {tab === "cards" && (
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {allCards.length === 0 ? (
              <div className="px-5 py-10 text-center text-slate-400 text-sm">No cards yet.</div>
            ) : (
              allCards.map((c) => (
                <div key={c._id} className="px-5 py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">{c.front}</div>
                    <div className="text-sm text-slate-500 mt-0.5">{c.back}</div>
                    <div className="text-xs text-slate-400 mt-1">
                      {c.subject} · {c.repetitions === 0 ? "new" : `every ${c.interval} day${c.interval === 1 ? "" : "s"}`} · next {new Date(c.dueDate).toLocaleDateString()}
                      {c.source !== "manual" && " · AI"}
                    </div>
                  </div>
                  <button onClick={() => deleteCard(c._id)} className="text-slate-300 hover:text-red-400 flex-shrink-0" aria-label="Delete card">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
