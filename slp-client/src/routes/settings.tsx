import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import React, { useEffect, useState } from "react";
import { User, Mail, Save, Edit3 } from "lucide-react";
import { api, syncUser } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: SettingsPage,
});

const capitalize = (s: string) =>
  s.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());

function SettingsPage() {
  const storedUser =
    typeof window !== "undefined"
      ? JSON.parse(localStorage.getItem("slp_user") || "{}")
      : {};

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [streak, setStreak] = useState<number>(storedUser.streak ?? 0);

  useEffect(() => {
    syncUser().then((u) => {
      if (u) setStreak(u.streak ?? 0);
    });
  }, []);

  const [profile, setProfile] = useState({
    name: storedUser.name || "",
    gender: storedUser.gender || "prefer_not_to_say",
    institution: storedUser.institution || "",
    yearOfStudy: storedUser.yearOfStudy || "",
    studyGoal: storedUser.studyGoal || "",
    fieldOfStudy: storedUser.fieldOfStudy || "",
  });

  const handleSave = async () => {
    if (!profile.name.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    setSaving(true);
    try {
      const res = await api.put("/auth/profile", profile);
      const updatedUser = { ...storedUser, ...res.data };
      localStorage.setItem("slp_user", JSON.stringify(updatedUser));
      setEditing(false);
      toast.success("Profile updated successfully");
    } catch (err: any) {
      toast.error(err.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 14,
    outline: "none",
    width: "100%",
    color: "#0F172A",
    background: "white",
  };

  const disabledStyle: React.CSSProperties = {
    ...inputStyle,
    background: "#F8FAFC",
    color: "#64748B",
    cursor: "not-allowed",
  };

  const fieldStyle: React.CSSProperties = {
    background: "#F8FAFC",
    borderRadius: 12,
    padding: "16px",
    border: "1px solid #E2E8F0",
  };

  return (
    <AppShell>
      <div className="px-10 py-8 max-w-3xl">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Settings</h1>
            <p className="mt-1 text-slate-500">Manage your account and preferences.</p>
          </div>
          {!editing ? (
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
              style={{ background: "#EEF2FF", color: "#6366F1", border: "1px solid #C7D2FE" }}
            >
              <Edit3 size={15} /> Edit Profile
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium"
                style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", color: "#475569" }}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
                style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", opacity: saving ? 0.7 : 1 }}
              >
                <Save size={15} /> {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          )}
        </div>

        {/* Avatar Banner */}
        <div
          className="rounded-2xl p-6 mb-6 flex items-center gap-5"
          style={{ background: "linear-gradient(135deg, #6366F1 0%, #4F46E5 60%, #06B6D4 100%)" }}
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold text-white flex-shrink-0"
            style={{ background: "rgba(255,255,255,0.2)" }}
          >
            {(profile.name || "S").charAt(0).toUpperCase()}
          </div>
          <div className="text-white">
            <div className="text-xl font-bold">{profile.name || "Student"}</div>
            <div className="text-indigo-200 text-sm">{storedUser.email || ""}</div>
            <div className="text-indigo-200 text-xs mt-1 capitalize">{storedUser.role || "student"} · StudyFlow</div>
          </div>
        </div>

        {/* Account Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: "#6366F1" }}>
            Account Information
          </h2>
          <div className="space-y-4">
            <div style={fieldStyle}>
              <div className="flex items-center gap-2 mb-1">
                <Mail size={14} style={{ color: "#6366F1" }} />
                <label className="text-xs font-medium uppercase tracking-widest" style={{ color: "#475569" }}>Email Address</label>
              </div>
              <div className="text-sm font-medium" style={{ color: "#0F172A" }}>{storedUser.email || "—"}</div>
              <div className="text-xs mt-1" style={{ color: "#94A3B8" }}>Email cannot be changed</div>
            </div>
            <div style={fieldStyle}>
              <div className="flex items-center gap-2 mb-1">
                <User size={14} style={{ color: "#6366F1" }} />
                <label className="text-xs font-medium uppercase tracking-widest" style={{ color: "#475569" }}>Account Role</label>
              </div>
              <div className="text-sm font-medium capitalize" style={{ color: "#0F172A" }}>{storedUser.role || "student"}</div>
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: "#6366F1" }}>
            Personal Details
          </h2>
          <div className="space-y-4">

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>Full Name *</label>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                disabled={!editing}
                placeholder="Your full name"
                style={editing ? inputStyle : disabledStyle}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>Gender</label>
              {editing ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { value: "male", label: "Male" },
                    { value: "female", label: "Female" },
                    { value: "other", label: "Other" },
                    { value: "prefer_not_to_say", label: "Prefer not to say" },
                  ].map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setProfile({ ...profile, gender: g.value })}
                      className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                      style={{
                        background: profile.gender === g.value ? "#6366F1" : "#F8FAFC",
                        color: profile.gender === g.value ? "white" : "#475569",
                        border: profile.gender === g.value ? "1px solid #6366F1" : "1px solid #E2E8F0",
                      }}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div style={disabledStyle}>
                  {profile.gender === "prefer_not_to_say"
                    ? "Prefer not to say"
                    : profile.gender
                      ? profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1)
                      : "Not specified"}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>Field of Study</label>
              {editing ? (
                <select
                  value={profile.fieldOfStudy}
                  onChange={(e) => setProfile({ ...profile, fieldOfStudy: e.target.value })}
                  style={inputStyle}
                >
                  <option value="">Select your field</option>
                  <option value="computer_science">Computer Science / IT</option>
                  <option value="engineering">Engineering</option>
                  <option value="medicine">Medicine / Health Sciences</option>
                  <option value="business">Business / Management</option>
                  <option value="arts">Arts / Humanities</option>
                  <option value="science">Pure Sciences</option>
                  <option value="law">Law</option>
                  <option value="education">Education</option>
                  <option value="design">Design / Architecture</option>
                  <option value="other">Other</option>
                </select>
              ) : (
                <div style={disabledStyle}>
                  {profile.fieldOfStudy ? capitalize(profile.fieldOfStudy) : "Not specified"}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>Institution / College</label>
              <input
                type="text"
                value={profile.institution}
                onChange={(e) => setProfile({ ...profile, institution: e.target.value })}
                disabled={!editing}
                placeholder="Your college or university name"
                style={editing ? inputStyle : disabledStyle}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>Year of Study</label>
              {editing ? (
                <select
                  value={profile.yearOfStudy}
                  onChange={(e) => setProfile({ ...profile, yearOfStudy: e.target.value })}
                  style={inputStyle}
                >
                  <option value="">Select year</option>
                  <option value="1st_year">1st Year</option>
                  <option value="2nd_year">2nd Year</option>
                  <option value="3rd_year">3rd Year</option>
                  <option value="4th_year">4th Year</option>
                  <option value="5th_year">5th Year</option>
                  <option value="postgraduate">Postgraduate</option>
                  <option value="phd">PhD / Research</option>
                  <option value="other">Other</option>
                </select>
              ) : (
                <div style={disabledStyle}>
                  {profile.yearOfStudy ? capitalize(profile.yearOfStudy) : "Not specified"}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Study Preferences */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: "#6366F1" }}>
            Study Preferences
          </h2>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "#475569" }}>My Study Goal</label>
            {editing ? (
              <select
                value={profile.studyGoal}
                onChange={(e) => setProfile({ ...profile, studyGoal: e.target.value })}
                style={inputStyle}
              >
                <option value="">Select your goal</option>
                <option value="crack_exam">Crack a competitive exam</option>
                <option value="improve_grades">Improve academic grades</option>
                <option value="learn_skill">Learn a new skill</option>
                <option value="research">Research and deep learning</option>
                <option value="placement">Placement / Job preparation</option>
                <option value="personal_growth">Personal growth</option>
                <option value="other">Other</option>
              </select>
            ) : (
              <div style={disabledStyle}>
                {profile.studyGoal ? capitalize(profile.studyGoal) : "Not specified"}
              </div>
            )}
          </div>
        </div>

        {/* Stats */}
        <div
          className="rounded-2xl p-6"
          style={{ background: "linear-gradient(135deg, #EEF2FF 0%, #F0F9FF 100%)", border: "1px solid #C7D2FE" }}
        >
          <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: "#6366F1" }}>
            Your Stats
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-xl p-4 text-center border border-slate-100">
              <div className="text-2xl font-bold" style={{ color: "#6366F1" }}>
                {streak}
              </div>
              <div className="text-xs text-slate-500 mt-1">Day Streak 🔥</div>
            </div>
            <div className="bg-white rounded-xl p-4 text-center border border-slate-100">
              <div className="text-2xl font-bold" style={{ color: "#10B981" }}>
                {storedUser.role === "student" ? "Active" : storedUser.role}
              </div>
              <div className="text-xs text-slate-500 mt-1">Account Status</div>
            </div>
          </div>
        </div>

      </div>
    </AppShell>
  );
}