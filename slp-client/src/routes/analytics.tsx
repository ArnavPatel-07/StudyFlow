import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell,
} from "recharts";
import { Flame, Clock, Layers, Gauge, Sparkles, BarChart3, RefreshCw, Bell, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { actionRoute } from "@/lib/actions";
import { fmtMinutes, localDay } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/analytics")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: AnalyticsPage,
});

type Point = { _id: string; count: number };

type Overview = {
  stats: {
    totalNotes: number; totalTasks: number; doneTasks: number; dueCards: number;
    studyMinutesWeek: number; completionRate: number; streak: number; longestStreak: number;
  };
  days: string[];
  notesActivity: Point[];
  tasksActivity: Point[];
  studyActivity: Point[];
  reviewsActivity: Point[];
};

type Insights = {
  productivityScore: number;
  level: string;
  breakdown: { completion: number | null; consistency: number; revision: number };
  activeDays: number;
  bestStudyHour: number | null;
  bestStudyLabel: string | null;
  hourly: number[];
  reminders: { type: string; text: string; action: string }[];
};

type Subject = { subject: string; reviews: number; accuracy: number | null; studyMinutes: number; cards: number; mastery: number };
type Progress = { subjects: Subject[]; weakest: { subject: string; accuracy: number } | null };
type Recs = { recommendations: { title: string; text: string; action: string }[]; source: string; model: string | null };

function series(days: string[], points: Point[], key: string) {
  const map = Object.fromEntries(points.map((p) => [p._id, p.count]));
  return days.map((d) => ({ day: localDay(d).toLocaleDateString("en", { weekday: "short" }), [key]: map[d] || 0 }));
}

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}`;

function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mb-4">{sub}</p>
      <div className="h-56">{children}</div>
    </div>
  );
}

function Bar100({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-slate-600">{label}</span>
        <span className="font-medium text-slate-900">{value === null ? "No tasks yet" : `${value}%`}</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </div>
    </div>
  );
}

function AnalyticsPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [recs, setRecs] = useState<Recs | null>(null);
  const [loading, setLoading] = useState(true);
  const [recsLoading, setRecsLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      const [o, i, p, r] = await Promise.allSettled([
        api.get("/analytics/overview"),
        api.get("/analytics/insights"),
        api.get("/analytics/progress"),
        api.get("/ai/recommendations"),
      ]);
      if (o.status === "fulfilled") setOverview(o.value.data);
      else toast.error("Failed to load analytics");
      if (i.status === "fulfilled") setInsights(i.value.data);
      if (p.status === "fulfilled") setProgress(p.value.data);
      if (r.status === "fulfilled") setRecs(r.value.data);
      setLoading(false);
    };
    load();
  }, []);

  const refreshRecs = useCallback(async () => {
    setRecsLoading(true);
    try {
      const res = await api.get("/ai/recommendations?refresh=true");
      setRecs(res.data);
    } catch {
      toast.error("Could not refresh recommendations");
    } finally {
      setRecsLoading(false);
    }
  }, []);

  const s = overview?.stats;
  const statCards = [
    { label: "Study Streak", value: loading ? "..." : `${s?.streak ?? 0} days`, sub: `Best: ${s?.longestStreak ?? 0} days`, Icon: Flame, color: "#F97316", bg: "#FFF7ED" },
    { label: "Productivity Score", value: loading ? "..." : `${insights?.productivityScore ?? 0}/100`, sub: insights?.level ?? "", Icon: Gauge, color: "#6366F1", bg: "#EEF2FF" },
    { label: "Studied This Week", value: loading ? "..." : fmtMinutes(s?.studyMinutesWeek ?? 0), sub: `${insights?.activeDays ?? 0} of 7 days active`, Icon: Clock, color: "#06B6D4", bg: "#F0F9FF" },
    { label: "Cards Due", value: loading ? "..." : String(s?.dueCards ?? 0), sub: "Spaced repetition queue", Icon: Layers, color: "#10B981", bg: "#ECFDF5" },
  ];

  const days = overview?.days ?? [];
  const studyData = overview ? series(days, overview.studyActivity, "minutes") : [];
  const reviewData = overview ? series(days, overview.reviewsActivity, "cards") : [];
  const taskData = overview ? series(days, overview.tasksActivity, "tasks") : [];
  const noteData = overview ? series(days, overview.notesActivity, "notes") : [];
  const hourly = (insights?.hourly ?? Array(24).fill(0)).map((count, h) => ({ hour: h, label: hourLabel(h), count }));

  return (
    <AppShell>
      <div
        className="relative overflow-hidden text-white px-10 py-10"
        style={{ background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 60%, #06B6D4 100%)" }}
      >
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-indigo-100">
            <BarChart3 size={14} /> Study Analytics
          </div>
          <h1 className="mt-2 text-3xl font-bold">Your progress this week</h1>
          <p className="mt-2 text-indigo-100 max-w-xl">
            Track how your habits are trending, when you study best, and where AI thinks you can improve.
          </p>
        </div>
      </div>

      <div className="px-10 py-8 space-y-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map(({ label, value, sub, Icon, color, bg }) => (
            <div key={label} className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <div className="text-sm text-slate-500">{label}</div>
                <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: bg }}>
                  <Icon size={18} style={{ color }} />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
              <div className="text-xs text-slate-400 mt-0.5">{sub}</div>
            </div>
          ))}
        </div>

        {insights && insights.reminders.length > 0 && (
          <div className="rounded-2xl p-5 border" style={{ background: "#FFFBEB", borderColor: "#FDE68A" }}>
            <div className="flex items-center gap-2 mb-3 font-semibold text-slate-900">
              <Bell size={16} style={{ color: "#F59E0B" }} /> Smart reminders from your study pattern
            </div>
            <div className="flex flex-wrap gap-2">
              {insights.reminders.map((r) => (
                <Link key={r.type} to={actionRoute(r.action)} className="text-sm px-3 py-1.5 rounded-full bg-white border border-amber-200 text-slate-700 hover:border-amber-400">
                  {r.text}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartCard title="Study Time — Last 7 Days" sub="Minutes logged with the focus timer">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={studyData}>
                <defs>
                  <linearGradient id="gStudy" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip formatter={(v) => [`${v} min`, "Studied"]} />
                <Area type="monotone" dataKey="minutes" stroke="#06B6D4" strokeWidth={2} fill="url(#gStudy)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Flashcards Reviewed — Last 7 Days" sub="Cards you answered in spaced-repetition sessions">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reviewData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="cards" fill="#6366F1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Tasks Completed — Last 7 Days" sub="Daily tasks completed">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="tasks" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Notes Created — Last 7 Days" sub="Daily notes logged">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={noteData}>
                <defs>
                  <linearGradient id="gNotes" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366F1" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="notes" stroke="#6366F1" strokeWidth={2} fill="url(#gNotes)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">When you study best</h3>
                <p className="text-xs text-slate-500">Your activity by hour of day (last 30 days)</p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Peak hour</div>
                <div className="text-lg font-bold" style={{ color: "#6366F1" }}>{insights?.bestStudyLabel ?? "—"}</div>
              </div>
            </div>
            <div className="h-48 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourly}>
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} interval={2} />
                  <YAxis hide allowDecimals={false} />
                  <Tooltip formatter={(v) => [`${v} actions`, "Activity"]} labelFormatter={(l) => `Around ${l}`} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {hourly.map((h) => (
                      <Cell key={h.hour} fill={h.hour === insights?.bestStudyHour ? "#6366F1" : "#C7D2FE"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {insights && insights.bestStudyHour === null && (
              <p className="text-xs text-slate-400 mt-2">Keep studying. Once there is enough activity we will find your best time.</p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h3 className="font-semibold text-slate-900">Productivity score</h3>
            <div className="mt-3 flex items-end gap-2">
              <div className="text-5xl font-bold" style={{ color: "#6366F1" }}>{insights?.productivityScore ?? 0}</div>
              <div className="text-sm text-slate-500 pb-2">/ 100 · {insights?.level}</div>
            </div>
            <div className="mt-5 space-y-4">
              <Bar100 label="Task completion" value={insights?.breakdown.completion ?? null} color="#10B981" />
              <Bar100 label="Daily consistency" value={insights?.breakdown.consistency ?? 0} color="#6366F1" />
              <Bar100 label="Revision volume" value={insights?.breakdown.revision ?? 0} color="#06B6D4" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Target size={18} style={{ color: "#6366F1" }} />
            <h3 className="font-semibold text-slate-900">Subject mastery</h3>
          </div>
          {!progress || progress.subjects.length === 0 ? (
            <p className="text-sm text-slate-400">Review flashcards or log study sessions to see progress per subject.</p>
          ) : (
            <div className="space-y-4">
              {progress.subjects.map((sub) => (
                <div key={sub.subject}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-slate-800">
                      {sub.subject}
                      {progress.weakest?.subject === sub.subject && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: "#FEF2F2", color: "#DC2626" }}>needs attention</span>
                      )}
                    </span>
                    <span className="text-slate-500 text-xs">
                      {sub.accuracy !== null ? `${sub.accuracy}% recalled · ` : ""}{sub.reviews} reviews · {fmtMinutes(sub.studyMinutes)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${sub.mastery}%`, background: "linear-gradient(90deg, #6366F1, #06B6D4)" }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl p-6 border" style={{ background: "linear-gradient(135deg, #EEF2FF 0%, #F0F9FF 100%)", borderColor: "#C7D2FE" }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "#6366F1" }}>
                <Sparkles size={18} className="text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900">AI Recommendations</h3>
                <p className="text-xs text-slate-500">
                  {recs?.source === "huggingface"
                    ? `Personalised by ${recs.model ?? "an open-source model"} from your notes, tasks and habits`
                    : recs
                      ? "Rule-based tips from your activity (AI model not connected)"
                      : "Loading..."}
                </p>
              </div>
            </div>
            <button
              onClick={refreshRecs}
              disabled={recsLoading}
              className="flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-600 disabled:opacity-60"
            >
              <RefreshCw size={14} className={recsLoading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(recs?.recommendations ?? []).map((r) => (
              <Link key={r.title} to={actionRoute(r.action)} className="bg-white border border-slate-200 rounded-xl p-4 hover:border-indigo-400 transition-colors">
                <div className="font-semibold text-slate-900">{r.title}</div>
                <div className="mt-1 text-sm text-slate-600">{r.text}</div>
              </Link>
            ))}
            {!recs && !loading && <div className="text-sm text-slate-500">Recommendations are unavailable right now.</div>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
