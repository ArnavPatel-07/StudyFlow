import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useCallback, useEffect, useRef, useState } from "react";
import { Timer as TimerIcon, Play, Pause, RotateCcw, CheckCircle2, Flame } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { fmtMinutes } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/timer")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: TimerPage,
});

const SUBJECTS = ["General", "Math", "Science", "History", "Biology", "Machine Learning", "Physics", "English", "Chemistry"];
const FOCUS_PRESETS = [15, 25, 50];
const BREAK_PRESETS = [5, 10, 15];

type Mode = "focus" | "break";

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.1;
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 500);
  } catch {
    /* sound is optional */
  }
}

const mmss = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

function TimerPage() {
  const [mode, setMode] = useState<Mode>("focus");
  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [remaining, setRemaining] = useState(25 * 60000);
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState("General");
  const [sessionsToday, setSessionsToday] = useState(0);
  const [todayMin, setTodayMin] = useState(0);
  const [weekMin, setWeekMin] = useState(0);
  const [streak, setStreak] = useState(0);
  const endAtRef = useRef(0);
  const doneRef = useRef(false);

  const total = (mode === "focus" ? focusMin : breakMin) * 60000;

  const loadStats = useCallback(async () => {
    try {
      const res = await api.get("/analytics/overview");
      const { days, studyActivity, stats } = res.data;
      const today = days[days.length - 1];
      setTodayMin(studyActivity.find((d: { _id: string; count: number }) => d._id === today)?.count ?? 0);
      setWeekMin(stats.studyMinutesWeek);
      setStreak(stats.streak);
    } catch {
      /* stats are decorative; the timer still works */
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const logSession = useCallback(
    async (minutes: number) => {
      try {
        await api.post("/activity/study-session", { minutes, subject });
        setSessionsToday((n) => n + 1);
        toast.success(`${minutes} minute${minutes === 1 ? "" : "s"} of ${subject} logged`);
        loadStats();
      } catch (err) {
        toast.error(apiErrorMessage(err, "Could not save your session"));
      }
    },
    [subject, loadStats],
  );

  const switchMode = useCallback(
    (next: Mode, fMin = focusMin, bMin = breakMin) => {
      setMode(next);
      setRunning(false);
      setRemaining((next === "focus" ? fMin : bMin) * 60000);
      doneRef.current = false;
    },
    [focusMin, breakMin],
  );

  const complete = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setRunning(false);
    beep();
    if (mode === "focus") {
      logSession(focusMin);
      toast("Focus session complete. Take a break!");
      switchMode("break");
    } else {
      toast("Break over. Ready for another round?");
      switchMode("focus");
    }
  }, [mode, focusMin, logSession, switchMode]);

  // absolute end-time clock: stays accurate even if the browser throttles a background tab
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = endAtRef.current - Date.now();
      if (left <= 0) {
        setRemaining(0);
        complete();
      } else {
        setRemaining(left);
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, complete]);

  useEffect(() => {
    if (!running) return;
    const prev = document.title;
    document.title = `${mmss(remaining)} · ${mode === "focus" ? "Focus" : "Break"}`;
    return () => {
      document.title = prev;
    };
  }, [running, remaining, mode]);

  useEffect(() => {
    if (!(running && mode === "focus")) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running, mode]);

  const start = () => {
    doneRef.current = false;
    endAtRef.current = Date.now() + remaining;
    setRunning(true);
  };
  const pause = () => {
    setRemaining(Math.max(0, endAtRef.current - Date.now()));
    setRunning(false);
  };
  const reset = () => {
    setRunning(false);
    setRemaining(total);
    doneRef.current = false;
  };

  const elapsedMin = Math.floor((total - remaining) / 60000);
  const finishEarly = async () => {
    setRunning(false);
    if (elapsedMin >= 1) await logSession(elapsedMin);
    else toast("Less than a minute studied. Nothing to log.");
    switchMode("focus");
  };

  const pickDuration = (m: number) => {
    if (running) return;
    if (mode === "focus") {
      setFocusMin(m);
      setRemaining(m * 60000);
    } else {
      setBreakMin(m);
      setRemaining(m * 60000);
    }
  };

  const R = 110;
  const C = 2 * Math.PI * R;
  const progress = total ? 1 - remaining / total : 0;
  const accent = mode === "focus" ? "#6366F1" : "#10B981";
  const presets = mode === "focus" ? FOCUS_PRESETS : BREAK_PRESETS;
  const selected = mode === "focus" ? focusMin : breakMin;

  return (
    <AppShell>
      <div
        className="relative overflow-hidden text-white px-10 py-10"
        style={{ background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 60%, #06B6D4 100%)" }}
      >
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-indigo-100">
            <TimerIcon size={14} /> Focus Timer
          </div>
          <h1 className="mt-2 text-3xl font-bold">Deep work, one session at a time</h1>
          <p className="mt-2 text-indigo-100 max-w-xl">
            Finished focus sessions are saved to your analytics and count towards your study streak.
          </p>
        </div>
      </div>

      <div className="px-10 py-8 max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center">
          <div className="inline-flex bg-slate-100 rounded-xl p-1 mb-6">
            {(["focus", "break"] as const).map((m) => (
              <button
                key={m}
                onClick={() => !running && switchMode(m)}
                disabled={running}
                className="px-5 py-1.5 rounded-lg text-sm font-medium disabled:cursor-not-allowed"
                style={{ background: mode === m ? "white" : "transparent", color: mode === m ? accent : "#64748B", boxShadow: mode === m ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}
              >
                {m === "focus" ? "Focus" : "Break"}
              </button>
            ))}
          </div>

          <div className="relative w-[260px] h-[260px]">
            <svg width="260" height="260" viewBox="0 0 260 260" className="-rotate-90">
              <circle cx="130" cy="130" r={R} fill="none" stroke="#E2E8F0" strokeWidth="12" />
              <circle
                cx="130" cy="130" r={R} fill="none" stroke={accent} strokeWidth="12" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - progress)}
                style={{ transition: running ? "stroke-dashoffset 0.3s linear" : "none" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-5xl font-bold text-slate-900 tabular-nums">{mmss(remaining)}</div>
              <div className="text-sm text-slate-500 mt-1">{mode === "focus" ? subject : "Rest your eyes"}</div>
            </div>
          </div>

          <div className="flex gap-2 mt-6">
            {presets.map((m) => (
              <button
                key={m}
                onClick={() => pickDuration(m)}
                disabled={running}
                className="px-3 py-1 rounded-full text-sm border disabled:opacity-50"
                style={{ borderColor: selected === m ? accent : "#E2E8F0", color: selected === m ? accent : "#64748B", background: selected === m ? "#F8FAFF" : "white" }}
              >
                {m} min
              </button>
            ))}
          </div>

          {mode === "focus" && (
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={running}
              className="mt-5 text-sm border border-slate-200 rounded-lg px-3 py-2 outline-none disabled:opacity-60"
            >
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-3 mt-6">
            {running ? (
              <button onClick={pause} className="flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold" style={{ background: "#F59E0B" }}>
                <Pause size={18} /> Pause
              </button>
            ) : (
              <button onClick={start} disabled={remaining <= 0} className="flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold disabled:opacity-50" style={{ background: accent }}>
                <Play size={18} /> {remaining < total ? "Resume" : "Start"}
              </button>
            )}
            <button onClick={reset} className="flex items-center gap-2 px-4 py-3 rounded-xl font-medium border border-slate-200 text-slate-600 hover:bg-slate-50">
              <RotateCcw size={16} /> Reset
            </button>
            {mode === "focus" && elapsedMin >= 1 && (
              <button onClick={finishEarly} className="flex items-center gap-2 px-4 py-3 rounded-xl font-medium border border-emerald-200 text-emerald-700 hover:bg-emerald-50">
                <CheckCircle2 size={16} /> Finish &amp; log {elapsedMin} min
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-sm text-slate-500">Studied today</div>
            <div className="mt-1 text-3xl font-bold text-slate-900">{fmtMinutes(todayMin)}</div>
            <div className="text-xs text-slate-400 mt-1">{sessionsToday} session{sessionsToday === 1 ? "" : "s"} this visit</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-sm text-slate-500">This week</div>
            <div className="mt-1 text-3xl font-bold text-slate-900">{fmtMinutes(weekMin)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: "#FFF7ED" }}>
              <Flame size={22} style={{ color: "#F97316" }} />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{streak} day{streak === 1 ? "" : "s"}</div>
              <div className="text-xs text-slate-500">Study streak</div>
            </div>
          </div>
          <p className="text-xs text-slate-400 px-1">
            Tip: keep this tab open while the timer runs. A session is saved when it finishes or when you press “Finish &amp; log”.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
