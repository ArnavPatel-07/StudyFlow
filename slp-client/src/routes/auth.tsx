import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Brain, Target, BarChart2, Check, ArrowDown } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
});

const HERO_IMAGES = [
  "https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=1600",
  "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=1600",
  "https://images.unsplash.com/photo-1517971071642-34a2d3ecc9cd?w=1600",
  "https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1600",
];

const QUOTES = [
  '"The beautiful thing about learning is that no one can take it away from you." — B.B. King',
  '"Success is the sum of small efforts, repeated day in and day out." — Robert Collier',
  '"An investment in knowledge pays the best interest." — Benjamin Franklin',
  '"The expert in anything was once a beginner." — Helen Hayes',
];

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

type Screen = "main" | "otp" | "forgot" | "forgot-otp" | "reset-password";

// OTP inputs as a proper top-level component
function OTPInputs({
  otp,
  onChange,
  onKeyDown,
}: {
  otp: string[];
  onChange: (i: number, v: string) => void;
  onKeyDown: (i: number, e: React.KeyboardEvent) => void;
}) {
  return (
    <div className="flex justify-center gap-3 mb-6">
      {otp.map((digit, i) => (
        <input
          key={i}
          id={`otp-${i}`}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={digit}
          onChange={(e) => onChange(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          className="w-12 h-14 text-center text-2xl font-bold outline-none transition-all"
          style={{
            border: digit ? "2px solid #6366F1" : "2px solid #E2E8F0",
            borderRadius: 10,
            color: "#0F172A",
            background: digit ? "#EEF2FF" : "white",
          }}
          autoFocus={i === 0}
        />
      ))}
    </div>
  );
}

// Resend button as top-level component
function ResendRow({
  countdown,
  resending,
  onResend,
}: {
  countdown: number;
  resending: boolean;
  onResend: () => void;
}) {
  return (
    <p className="text-center text-sm mt-3" style={{ color: "#475569" }}>
      Didn't receive it?{" "}
      {countdown > 0 ? (
        <span style={{ color: "#94A3B8" }}>Resend in {countdown}s</span>
      ) : (
        <button
          onClick={onResend}
          disabled={resending}
          className="font-semibold"
          style={{ color: "#6366F1" }}
        >
          {resending ? "Sending..." : "Resend OTP"}
        </button>
      )}
    </p>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [heroIdx, setHeroIdx] = useState(0);
  const [tab, setTab] = useState<"login" | "register">("login");
  const [screen, setScreen] = useState<Screen>("main");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [pendingEmail, setPendingEmail] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setHeroIdx((i) => (i + 1) % HERO_IMAGES.length), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  const resetOtp = () => setOtp(["", "", "", "", "", ""]);

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);
    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    }
  };

  // Signs in to a REAL demo account (created by `npm run seed` in the server) so every
  // feature works. The old version stored a fake token that the server rejects.
  const handleDemo = async () => {
    try {
      const res = await api.post("/auth/login", { email: "demo@studyflow.com", password: "Demo@123" });
      localStorage.setItem("slp_token", res.data.token);
      localStorage.setItem("slp_user", JSON.stringify(res.data.user));
      navigate({ to: "/dashboard" });
    } catch {
      toast.error("Demo account not found. Run `npm run seed` in the server folder first.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    if (!isValidEmail(form.email)) {
      toast.error("Please enter a valid email address");
      setLoading(false);
      return;
    }
    if (form.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      setLoading(false);
      return;
    }
    if (tab === "register" && !form.name.trim()) {
      toast.error("Name is required");
      setLoading(false);
      return;
    }
    try {
      if (tab === "login") {
        const res = await api.post("/auth/login", {
          email: form.email,
          password: form.password,
        });
        // Store token first
        localStorage.setItem("slp_token", res.data.token);
        // Fetch full profile including settings fields
        try {
          const meRes = await api.get("/auth/me");
          localStorage.setItem("slp_user", JSON.stringify(meRes.data));
        } catch {
          localStorage.setItem("slp_user", JSON.stringify(res.data.user));
        }
        toast.success("Welcome back!");
        navigate({ to: "/dashboard" });
      }
      else {
        await api.post("/auth/register", {
          name: form.name,
          email: form.email,
          password: form.password,
        });
        setPendingEmail(form.email);
        setScreen("otp");
        setCountdown(60);
        toast.success("OTP sent to your email!");
      }
    } catch (err: any) {
      toast.error(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    const otpValue = otp.join("");
    if (otpValue.length !== 6) { toast.error("Enter all 6 digits"); return; }
    setLoading(true);
    try {
      const res = await api.post("/auth/verify-otp", { email: pendingEmail, otp: otpValue });
      localStorage.setItem("slp_token", res.data.token);
      localStorage.setItem("slp_user", JSON.stringify(res.data.user));
      toast.success("Email verified! Welcome to StudyFlow 🎉");
      navigate({ to: "/dashboard" });
    } catch (err: any) {
      toast.error(err.message || "Invalid OTP");
      resetOtp();
      document.getElementById("otp-0")?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (countdown > 0) return;
    setResending(true);
    try {
      await api.post("/auth/resend-otp", { email: pendingEmail });
      toast.success("OTP resent!");
      setCountdown(60);
      resetOtp();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(forgotEmail)) {
      toast.error("Enter a valid email address");
      return;
    }
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: forgotEmail });
      setPendingEmail(forgotEmail);
      setScreen("forgot-otp");
      setCountdown(60);
      resetOtp();
      toast.success("OTP sent to your registered email!");
    } catch (err: any) {
      toast.error(err.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotOTP = async () => {
    const otpValue = otp.join("");
    if (otpValue.length !== 6) { toast.error("Enter all 6 digits"); return; }
    setLoading(true);
    try {
      await api.post("/auth/verify-forgot-otp", { email: pendingEmail, otp: otpValue });
      toast.success("OTP verified! Set your new password.");
      setScreen("reset-password");
      resetOtp();
    } catch (err: any) {
      toast.error(err.message || "Invalid OTP");
      resetOtp();
      document.getElementById("otp-0")?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResendForgotOTP = async () => {
    if (countdown > 0) return;
    setResending(true);
    try {
      await api.post("/auth/forgot-password", { email: pendingEmail });
      toast.success("OTP resent!");
      setCountdown(60);
      resetOtp();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    if (newPassword !== confirmPassword) { toast.error("Passwords do not match"); return; }
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { email: pendingEmail, newPassword });
      toast.success("Password reset! Please login.");
      setScreen("main");
      setTab("login");
      setNewPassword("");
      setConfirmPassword("");
      setForgotEmail("");
    } catch (err: any) {
      toast.error(err.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const cardStyle = {
    background: "white",
    border: "1px solid #E2E8F0",
    borderRadius: 20,
    boxShadow: "0 20px 60px rgba(99,102,241,0.12)",
    padding: 40,
    width: "100%",
    maxWidth: 420,
  };

  const screenBg = {
    background: "linear-gradient(135deg, #EEF2FF 0%, #F0F9FF 100%)",
    fontFamily: "Inter, sans-serif",
  };

  if (screen === "otp") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={screenBg}>
        <div style={cardStyle}>
          <div className="text-center mb-8">
            <div className="text-3xl mb-3">📧</div>
            <h2 className="text-2xl font-bold" style={{ color: "#0F172A" }}>Verify your email</h2>
            <p className="mt-2 text-sm" style={{ color: "#475569" }}>We sent a 6-digit OTP to</p>
            <p className="font-semibold mt-1" style={{ color: "#6366F1" }}>{pendingEmail}</p>
          </div>
          <OTPInputs otp={otp} onChange={handleOtpChange} onKeyDown={handleOtpKeyDown} />
          <button
            onClick={handleVerifyOTP}
            disabled={loading || otp.join("").length !== 6}
            className="w-full py-3 text-white font-medium rounded-lg mb-2"
            style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", opacity: loading || otp.join("").length !== 6 ? 0.6 : 1 }}
          >
            {loading ? "Verifying..." : "Verify Email"}
          </button>
          <ResendRow countdown={countdown} resending={resending} onResend={handleResendOTP} />
          <button onClick={() => { setScreen("main"); resetOtp(); }} className="mt-4 w-full text-center text-sm" style={{ color: "#94A3B8" }}>
            ← Back to register
          </button>
        </div>
      </div>
    );
  }

  if (screen === "forgot") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={screenBg}>
        <div style={cardStyle}>
          <div className="text-center mb-8">
            <div className="text-3xl mb-3">🔑</div>
            <h2 className="text-2xl font-bold" style={{ color: "#0F172A" }}>Forgot password?</h2>
            <p className="mt-2 text-sm" style={{ color: "#475569" }}>
              Enter your registered email. If an account exists, we'll send an OTP.
            </p>
          </div>
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>Registered Email</label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full px-3 py-2.5 outline-none text-sm"
                style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-white font-medium"
              style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", borderRadius: 8, opacity: loading ? 0.7 : 1 }}
            >
              {loading ? "Checking..." : "Send OTP"}
            </button>
          </form>
          <button onClick={() => setScreen("main")} className="mt-4 w-full text-center text-sm" style={{ color: "#94A3B8" }}>
            ← Back to login
          </button>
        </div>
      </div>
    );
  }

  if (screen === "forgot-otp") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={screenBg}>
        <div style={cardStyle}>
          <div className="text-center mb-8">
            <div className="text-3xl mb-3">📧</div>
            <h2 className="text-2xl font-bold" style={{ color: "#0F172A" }}>Enter OTP</h2>
            <p className="mt-2 text-sm" style={{ color: "#475569" }}>OTP sent to</p>
            <p className="font-semibold mt-1" style={{ color: "#6366F1" }}>{pendingEmail}</p>
          </div>
          <OTPInputs otp={otp} onChange={handleOtpChange} onKeyDown={handleOtpKeyDown} />
          <button
            onClick={handleVerifyForgotOTP}
            disabled={loading || otp.join("").length !== 6}
            className="w-full py-3 text-white font-medium rounded-lg mb-2"
            style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", opacity: loading || otp.join("").length !== 6 ? 0.6 : 1 }}
          >
            {loading ? "Verifying..." : "Verify OTP"}
          </button>
          <ResendRow countdown={countdown} resending={resending} onResend={handleResendForgotOTP} />
          <button onClick={() => setScreen("forgot")} className="mt-4 w-full text-center text-sm" style={{ color: "#94A3B8" }}>
            ← Back
          </button>
        </div>
      </div>
    );
  }

  if (screen === "reset-password") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={screenBg}>
        <div style={cardStyle}>
          <div className="text-center mb-8">
            <div className="text-3xl mb-3">🔒</div>
            <h2 className="text-2xl font-bold" style={{ color: "#0F172A" }}>Set new password</h2>
            <p className="mt-2 text-sm" style={{ color: "#475569" }}>Choose a strong password.</p>
          </div>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>New Password</label>
              <input
                type="password"
                required
                placeholder="Min. 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2.5 outline-none text-sm"
                style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>Confirm Password</label>
              <input
                type="password"
                required
                placeholder="Repeat your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2.5 outline-none text-sm"
                style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-white font-medium"
              style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", borderRadius: 8, opacity: loading ? 0.7 : 1 }}
            >
              {loading ? "Resetting..." : "Reset Password"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Inter, sans-serif" }} className="text-slate-900">
      <nav className="fixed top-0 left-0 right-0 z-50 border-b" style={{ background: "rgba(255,255,255,0.85)", backdropFilter: "blur(12px)", borderColor: "#E2E8F0" }}>
        <div className="max-w-7xl mx-auto flex items-center justify-between px-6 py-4">
          <div className="font-bold text-lg" style={{ color: "#0F172A" }}>📚 StudyFlow</div>
          <div className="flex items-center gap-6 text-sm">
            <button onClick={() => scrollTo("features")} className="hidden sm:inline text-slate-700">Features</button>
            <button onClick={() => scrollTo("how")} className="hidden sm:inline text-slate-700">How it works</button>
            <button onClick={() => scrollTo("login")} className="text-white font-medium px-4 py-2" style={{ background: "#6366F1", borderRadius: 8 }}>Sign In</button>
          </div>
        </div>
      </nav>

      <section className="relative w-full overflow-hidden" style={{ height: "100vh" }}>
        <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, #0F172A 0%, #312E81 100%)" }} />
        {HERO_IMAGES.map((src, i) => (
          <div key={src} className="absolute inset-0 bg-cover bg-center transition-opacity duration-1000" style={{ backgroundImage: `url(${src})`, opacity: i === heroIdx ? 1 : 0 }} />
        ))}
        <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, rgba(15,23,42,0.85) 0%, rgba(99,102,241,0.6) 100%)" }} />
        <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6">
          <div className="inline-block px-4 py-1.5 mb-6 rounded-full text-sm" style={{ background: "rgba(99,102,241,0.2)", border: "1px solid rgba(99,102,241,0.4)", color: "#C7D2FE" }}>
            ✨ AI-Powered Learning Platform
          </div>
          <h1 className="font-bold leading-tight" style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)" }}>
            <span className="block text-white">Study Smarter.</span>
            <span className="block" style={{ color: "#A5B4FC" }}>Achieve More.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg" style={{ color: "#CBD5E1" }}>
            StudyFlow brings your notes, tasks, and AI recommendations into one beautiful workspace — built for focused students.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button onClick={() => scrollTo("login")} className="px-6 py-3 text-white font-medium" style={{ background: "#6366F1", borderRadius: 8, boxShadow: "0 4px 15px rgba(99,102,241,0.4)" }}>
              Get Started Free
            </button>
            <button onClick={() => scrollTo("how")} className="px-6 py-3 text-white font-medium" style={{ background: "transparent", border: "2px solid rgba(255,255,255,0.4)", borderRadius: 8 }}>
              See How It Works ↓
            </button>
          </div>
          <div className="absolute bottom-8 left-8 max-w-sm text-left text-white text-sm hidden md:block">
            {QUOTES[heroIdx % QUOTES.length]}
          </div>
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3">
            <div className="flex gap-2">
              {HERO_IMAGES.map((_, i) => (
                <span key={i} className="w-2 h-2 rounded-full" style={{ background: i === heroIdx ? "#A5B4FC" : "rgba(255,255,255,0.4)" }} />
              ))}
            </div>
            <ArrowDown className="animate-bounce" style={{ color: "#A5B4FC" }} size={24} />
          </div>
        </div>
      </section>

      <section id="features" style={{ background: "#FFFFFF", padding: "100px 0" }}>
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-12">
            <div className="text-sm font-semibold uppercase tracking-widest" style={{ color: "#6366F1" }}>About StudyFlow</div>
            <h2 className="mt-3 font-bold" style={{ color: "#0F172A", fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}>Everything you need to learn better</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { Icon: Brain, bg: "#EEF2FF", color: "#6366F1", title: "AI-Powered Notes", text: "Summarize any note instantly with AI. Get the key points without reading everything again." },
              { Icon: Target, bg: "#ECFDF5", color: "#10B981", title: "Smart Task Management", text: "Organize your study tasks in a Kanban board. Never miss a deadline again." },
              { Icon: BarChart2, bg: "#F0F9FF", color: "#06B6D4", title: "Study Analytics", text: "Track your learning patterns, study streaks, and productivity over time." },
            ].map(({ Icon, bg, color, title, text }) => (
              <div key={title} className="p-8" style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 16 }}>
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-5" style={{ background: bg }}>
                  <Icon style={{ color }} size={24} />
                </div>
                <h3 className="text-lg font-semibold mb-2" style={{ color: "#0F172A" }}>{title}</h3>
                <p style={{ color: "#475569" }}>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ background: "linear-gradient(135deg, #F8FAFC 0%, #EEF2FF 100%)", padding: "100px 0" }}>
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="text-sm font-semibold uppercase tracking-widest" style={{ color: "#6366F1" }}>Our Aim</div>
            <h2 className="mt-3 font-bold" style={{ color: "#0F172A", fontSize: "clamp(1.75rem, 3.5vw, 2.5rem)" }}>Built for students who want to do more</h2>
            <p className="mt-5 text-lg leading-relaxed" style={{ color: "#475569" }}>
              Most students waste hours switching between apps. StudyFlow unifies everything into one intelligent workspace that adapts to how you study.
            </p>
          </div>
          <ul className="space-y-4">
            {[
              "Centralize notes, tasks, and progress in one place",
              "Use AI to study more efficiently, not just harder",
              "Build consistent study habits with streak tracking",
              "Collaborate with peers in shared study groups",
            ].map((t) => (
              <li key={t} className="flex items-start gap-3">
                <span className="mt-1 flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center" style={{ background: "#6366F1" }}>
                  <Check size={14} className="text-white" strokeWidth={3} />
                </span>
                <span style={{ color: "#0F172A" }}>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="how" style={{ background: "#FFFFFF", padding: "100px 0" }}>
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="text-sm font-semibold uppercase tracking-widest" style={{ color: "#6366F1" }}>How It Works</div>
            <h2 className="mt-3 font-bold" style={{ color: "#0F172A", fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}>Three steps to study better</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { n: 1, title: "Create your workspace", text: "Sign up free and set up your notes and tasks in under 2 minutes." },
              { n: 2, title: "Let AI assist you", text: "Summarize notes, get study recommendations, and track your progress automatically." },
              { n: 3, title: "Build the habit", text: "Daily streaks, reminders, and analytics keep you consistent and motivated." },
            ].map((s) => (
              <div key={s.n} className="text-center">
                <div className="mx-auto w-16 h-16 rounded-full flex items-center justify-center text-white text-2xl font-bold mb-5" style={{ background: "linear-gradient(135deg, #6366F1, #06B6D4)", boxShadow: "0 4px 15px rgba(99,102,241,0.3)" }}>
                  {s.n}
                </div>
                <h3 className="text-lg font-semibold mb-2" style={{ color: "#0F172A" }}>{s.title}</h3>
                <p style={{ color: "#475569" }}>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="login" style={{ background: "linear-gradient(135deg, #EEF2FF 0%, #F0F9FF 100%)", padding: "80px 0" }}>
        <div className="max-w-md mx-auto px-6">
          <div style={{ ...cardStyle, maxWidth: "100%" }}>
            <div className="text-center mb-6">
              <div className="text-2xl font-bold" style={{ color: "#6366F1" }}>📚 StudyFlow</div>
              <h2 className="mt-4 text-2xl font-bold" style={{ color: "#0F172A" }}>
                {tab === "login" ? "Welcome back" : "Create account"}
              </h2>
              <p className="mt-1 text-sm" style={{ color: "#475569" }}>
                {tab === "login" ? "Sign in to continue your journey" : "Join thousands of students today"}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 mb-6 rounded-lg" style={{ background: "#F8FAFC" }}>
              {(["login", "register"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="py-2 text-sm font-medium rounded-lg transition-all"
                  style={{ background: tab === t ? "#6366F1" : "transparent", color: tab === t ? "#fff" : "#475569" }}
                >
                  {t === "login" ? "Login" : "Register"}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === "register" && (
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>Full Name</label>
                  <input
                    type="text"
                    placeholder="Your full name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2.5 outline-none text-sm"
                    style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2.5 outline-none text-sm"
                  style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: "#475569" }}>Password</label>
                <input
                  type="password"
                  required
                  placeholder="Min. 6 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3 py-2.5 outline-none text-sm"
                  style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}
                />
              </div>

              {tab === "login" && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => setScreen("forgot")}
                    className="text-xs font-medium"
                    style={{ color: "#6366F1" }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-white font-medium"
                style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", borderRadius: 8, boxShadow: "0 4px 15px rgba(99,102,241,0.35)", opacity: loading ? 0.7 : 1 }}
              >
                {loading ? "Please wait..." : tab === "login" ? "Sign In" : "Send Verification OTP"}
              </button>

              <button
                type="button"
                onClick={handleDemo}
                className="w-full py-2.5 font-medium text-sm"
                style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", color: "#475569", borderRadius: 8 }}
              >
                🚀 Try Demo Mode
              </button>
            </form>
          </div>
          <p className="mt-6 text-center text-xs" style={{ color: "#94A3B8" }}>
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </section>
    </div>
  );
}