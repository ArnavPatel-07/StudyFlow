import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import {
  Flame, FileText, CheckSquare, Clock, Plus, Sparkles, Layers, BookOpen, Timer, Bell, ArrowRight,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, getStoredUser } from "@/lib/api";
import { actionRoute } from "@/lib/actions";
import { timeAgo, fmtMinutes } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: DashboardPage,
});

type Stats = {
  totalNotes: number;
  totalTasks: number;
  doneTasks: number;
  todayTasks: number;
  overdueTasks: number;
  dueCards: number;
  studyMinutesWeek: number;
  completionRate: number;
  streak: number;
};

type Note = { _id: string; title: string; subject: string; updatedAt: string };
type Reminder = { type: string; text: string; action: string };

const EMPTY_STATS: Stats = {
  totalNotes: 0, totalTasks: 0, doneTasks: 0, todayTasks: 0, overdueTasks: 0,
  dueCards: 0, studyMinutesWeek: 0, completionRate: 0, streak: 0,
};

function DashboardPage() {
  const user = getStoredUser();

  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [recentNotes, setRecentNotes] = useState<Note[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      // allSettled: one failing endpoint should not blank the whole dashboard
      const [overview, notes, insights] = await Promise.allSettled([
        api.get("/analytics/overview"),
        api.get("/notes?limit=4"),
        api.get("/analytics/insights"),
      ]);
      if (overview.status === "fulfilled") setStats(overview.value.data.stats);
      else toast.error("Failed to load dashboard data");
      if (notes.status === "fulfilled") setRecentNotes(notes.value.data.slice(0, 4));
      if (insights.status === "fulfilled") setReminders(insights.value.data.reminders);
      setLoading(false);
    };
    fetchData();
  }, []);

  const statCards = [
    { label: "Study Streak", value: loading ? "..." : `${stats.streak} day${stats.streak === 1 ? "" : "s"}`, Icon: Flame, color: "#F97316", bg: "#FFF7ED" },
    { label: "Cards Due", value: loading ? "..." : String(stats.dueCards), Icon: Layers, color: "#6366F1", bg: "#EEF2FF" },
    { label: "Tasks Done", value: loading ? "..." : `${stats.doneTasks} / ${stats.totalTasks}`, Icon: CheckSquare, color: "#10B981", bg: "#ECFDF5" },
    { label: "Studied This Week", value: loading ? "..." : fmtMinutes(stats.studyMinutesWeek), Icon: Clock, color: "#06B6D4", bg: "#F0F9FF" },
  ];

  const actions = [
    { to: "/revision", label: "Revise Cards", Icon: Layers, color: "#6366F1" },
    { to: "/timer", label: "Start Focus Session", Icon: Timer, color: "#F97316" },
    { to: "/notes", label: "New Note", Icon: Plus, color: "#06B6D4" },
    { to: "/tasks", label: "Add Task", Icon: CheckSquare, color: "#10B981" },
  ] as const;

  const streakMsg =
    stats.streak > 0
      ? `You're on a ${stats.streak}-day streak. Keep the momentum going with a focused session today.`
      : "Start a streak today: one focus session or a few flashcards is enough.";

  return (
    <AppShell>
      <div
        className="relative overflow-hidden text-white px-10 py-10"
        style={{ background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 60%, #06B6D4 100%)" }}
      >
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-indigo-100">
            <Sparkles size={14} /> Welcome back
          </div>
          <h1 className="mt-2 text-3xl font-bold">
            Hi {user.name || "Student"} — ready to study?
          </h1>
          <p className="mt-2 text-indigo-100 max-w-xl">{streakMsg}</p>
          {stats.dueCards > 0 && (
            <Link
              to="/revision"
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-white"
              style={{ color: "#4F46E5" }}
            >
              Revise {stats.dueCards} due card{stats.dueCards === 1 ? "" : "s"} <ArrowRight size={15} />
            </Link>
          )}
        </div>
        <BookOpen size={200} className="absolute -right-6 -bottom-6 text-white/10" />
      </div>

      <div className="px-10 py-8 space-y-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map(({ label, value, Icon, color, bg }) => (
            <div key={label} className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <div className="text-sm text-slate-500">{label}</div>
                <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: bg }}>
                  <Icon size={18} style={{ color }} />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
            </div>
          ))}
        </div>

        {reminders.length > 0 && (
          <div className="rounded-2xl p-5 border" style={{ background: "#FFFBEB", borderColor: "#FDE68A" }}>
            <div className="flex items-center gap-2 mb-3 font-semibold text-slate-900">
              <Bell size={16} style={{ color: "#F59E0B" }} /> Today's smart reminders
            </div>
            <div className="flex flex-wrap gap-2">
              {reminders.map((r) => (
                <Link
                  key={r.type}
                  to={actionRoute(r.action)}
                  className="text-sm px-3 py-1.5 rounded-full bg-white border border-amber-200 text-slate-700 hover:border-amber-400"
                >
                  {r.text}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div>
          <h2 className="text-lg font-semibold text-slate-900 mb-3">Quick Actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {actions.map(({ to, label, Icon, color }) => (
              <Link
                key={to}
                to={to}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4 transition-all hover:border-indigo-500 hover:shadow-md"
              >
                <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: color }}>
                  <Icon size={20} className="text-white" />
                </div>
                <div>
                  <div className="font-semibold text-slate-900">{label}</div>
                  <div className="text-xs text-slate-500">Jump right in</div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-slate-900">Recent Notes</h2>
            <Link to="/notes" className="text-sm font-medium" style={{ color: "#6366F1" }}>
              View all →
            </Link>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {loading ? (
              <div className="px-5 py-8 text-center text-slate-400">Loading...</div>
            ) : recentNotes.length === 0 ? (
              <div className="px-5 py-8 text-center text-slate-400">No notes yet. Create your first note!</div>
            ) : (
              recentNotes.map((n) => (
                <div key={n._id} className="flex items-center justify-between px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "#EEF2FF" }}>
                      <FileText size={16} style={{ color: "#6366F1" }} />
                    </div>
                    <div>
                      <div className="font-medium text-slate-900">{n.title}</div>
                      <div className="text-xs text-slate-500">{n.subject}</div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">{timeAgo(n.updatedAt)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
