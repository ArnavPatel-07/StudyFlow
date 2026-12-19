import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import {
  LayoutDashboard,
  FileText,
  CheckSquare,
  BarChart3,
  Settings,
  LogOut,
  Layers,
  Timer,
  Users,
} from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { useAuth } from "@/hooks/useAuth";
import { syncUser } from "@/lib/api";
import { disconnectSocket, getSocket } from "@/lib/socket";

const NAV = [
  { to: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/notes", label: "Notes", Icon: FileText },
  { to: "/tasks", label: "Tasks", Icon: CheckSquare },
  { to: "/revision", label: "Revision", Icon: Layers },
  { to: "/timer", label: "Focus Timer", Icon: Timer },
  { to: "/groups", label: "Study Groups", Icon: Users },
  { to: "/analytics", label: "Analytics", Icon: BarChart3 },
  { to: "/settings", label: "Settings", Icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { logout: clearAuth } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // open the live connection early (notifications work on every page) and refresh the cached user (streak)
  useEffect(() => {
    getSocket();
    syncUser();
  }, []);

  const logout = () => {
    disconnectSocket();
    clearAuth(); // clears localStorage and the auth context
    navigate({ to: "/auth" });
  };

  return (
    <div
      className="min-h-screen flex bg-slate-50"
      style={{ fontFamily: "Inter, sans-serif" }}
    >
      <aside
        className="w-60 flex-shrink-0 flex flex-col text-white p-5 relative z-40"
        style={{ background: "linear-gradient(180deg, #0F172A 0%, #1E1B4B 100%)" }}
      >
        <div className="mb-8 flex items-center justify-between">
          <div className="text-lg font-bold flex items-center gap-2">
            📚 <span>StudyFlow</span>
          </div>
          <NotificationBell />
        </div>
        <nav className="flex-1 space-y-1">
          {NAV.map(({ to, label, Icon }) => {
            const active = pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all"
                style={{
                  background: active ? "#6366F1" : "transparent",
                  color: active ? "#fff" : "#CBD5E1",
                }}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>
        <button
          onClick={logout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:bg-white/5"
        >
          <LogOut size={18} /> Logout
        </button>
      </aside>
      <main className="flex-1 min-w-0 overflow-x-hidden">{children}</main>
    </div>
  );
}
