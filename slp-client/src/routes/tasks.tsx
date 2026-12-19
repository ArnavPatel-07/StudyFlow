import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Plus, Calendar, Flag, Trash2, X, Bell } from "lucide-react";
import { useState, useEffect } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/tasks")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("slp_token");
    if (!token) throw redirect({ to: "/auth" });
  },
  component: TasksPage,
});

type Task = {
  _id: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  status: "todo" | "in_progress" | "done";
  dueDate: string | null;
  reminderAt: string | null;
  reminded: boolean;
};

const PRIORITY_COLOR: Record<Task["priority"], string> = {
  high: "#EF4444",
  medium: "#F59E0B",
  low: "#10B981",
};

const COLUMNS: { key: Task["status"]; title: string; color: string }[] = [
  { key: "todo", title: "To Do", color: "#6366F1" },
  { key: "in_progress", title: "In Progress", color: "#F59E0B" },
  { key: "done", title: "Done", color: "#10B981" },
];

const emptyForm = (status: Task["status"] = "todo") => ({
  title: "",
  description: "",
  priority: "medium" as Task["priority"],
  status,
  dueDate: "",
  reminderAt: "", // datetime-local value, e.g. 2026-12-20T18:30
});

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPanel, setShowPanel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newTask, setNewTask] = useState(emptyForm());

  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    try {
      const res = await api.get("/tasks");
      setTasks(res.data);
    } catch {
      toast.error("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  // the "+" on a column creates a task in THAT column
  const openPanel = (status: Task["status"] = "todo") => {
    setNewTask(emptyForm(status));
    setShowPanel(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post("/tasks", {
        ...newTask,
        reminderAt: newTask.reminderAt ? new Date(newTask.reminderAt).toISOString() : "",
      });
      setTasks((prev) => [res.data, ...prev]);
      setShowPanel(false);
      toast.success(newTask.reminderAt ? "Task created — you'll get a reminder" : "Task created");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to create task"));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: Task["status"]) => {
    try {
      const res = await api.patch(`/tasks/${taskId}/status`, { status });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? res.data : t)));
      toast.success(status === "done" ? "Nice work! Task completed" : "Status updated");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update status"));
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
      toast.success("Task deleted");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete task"));
    }
  };

  const getTasksByStatus = (status: Task["status"]) => tasks.filter((t) => t.status === status);
  const today = startOfToday();

  return (
    <AppShell>
      <div className="px-10 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Tasks</h1>
            <p className="mt-1 text-slate-500">Plan, focus, and finish your study work.</p>
          </div>
          <button
            onClick={() => openPanel("todo")}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-white font-medium"
            style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", boxShadow: "0 4px 15px rgba(99,102,241,0.35)" }}
          >
            <Plus size={18} /> New Task
          </button>
        </div>

        {loading ? (
          <div className="text-center text-slate-400 py-20">Loading tasks...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {COLUMNS.map((col) => {
              const colTasks = getTasksByStatus(col.key);
              return (
                <div key={col.key} className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: col.color }} />
                      <h2 className="font-semibold text-slate-900">{col.title}</h2>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                        {colTasks.length}
                      </span>
                    </div>
                    <button onClick={() => openPanel(col.key)} className="text-slate-400 hover:text-slate-600">
                      <Plus size={16} />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {colTasks.length === 0 ? (
                      <div className="text-center text-slate-300 text-sm py-8">No tasks</div>
                    ) : (
                      colTasks.map((t) => {
                        const overdue = t.status !== "done" && t.dueDate && new Date(t.dueDate) < today;
                        return (
                          <div
                            key={t._id}
                            className="bg-slate-50 border rounded-xl p-4 hover:shadow-sm transition-shadow"
                            style={{ borderColor: overdue ? "#FECACA" : "#E2E8F0" }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div
                                className="font-medium text-slate-900"
                                style={{ textDecoration: t.status === "done" ? "line-through" : "none", opacity: t.status === "done" ? 0.6 : 1 }}
                              >
                                {t.title}
                              </div>
                              <div className="flex items-center gap-1">
                                <Flag size={14} style={{ color: PRIORITY_COLOR[t.priority] }} />
                                <button onClick={() => handleDelete(t._id)} className="text-slate-300 hover:text-red-400">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                            {t.description && <p className="text-xs text-slate-500 mt-1">{t.description}</p>}
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                              {t.dueDate && (
                                <span className="text-xs flex items-center gap-1" style={{ color: overdue ? "#DC2626" : "#64748B" }}>
                                  <Calendar size={11} />
                                  {new Date(t.dueDate).toLocaleDateString()}
                                  {overdue && " · overdue"}
                                </span>
                              )}
                              {t.reminderAt && t.status !== "done" && (
                                <span className="text-xs text-slate-500 flex items-center gap-1" title="Reminder">
                                  <Bell size={11} style={{ color: t.reminded ? "#94A3B8" : "#F59E0B" }} />
                                  {new Date(t.reminderAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                                </span>
                              )}
                              <select
                                value={t.status}
                                onChange={(e) => handleStatusChange(t._id, e.target.value as Task["status"])}
                                className="text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none ml-auto"
                                style={{ color: col.color }}
                              >
                                <option value="todo">To Do</option>
                                <option value="in_progress">In Progress</option>
                                <option value="done">Done</option>
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showPanel && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setShowPanel(false)} />
          <div className="relative w-full max-w-md bg-white h-full shadow-2xl p-8 overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-slate-900">New Task</h2>
              <button onClick={() => setShowPanel(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  placeholder="Task title"
                  autoFocus
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  placeholder="Optional description"
                  rows={3}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as Task["priority"] })}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Column</label>
                  <select
                    value={newTask.status}
                    onChange={(e) => setNewTask({ ...newTask, status: e.target.value as Task["status"] })}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={newTask.dueDate}
                  onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Remind me at</label>
                <input
                  type="datetime-local"
                  value={newTask.reminderAt}
                  onChange={(e) => setNewTask({ ...newTask, reminderAt: e.target.value })}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 text-sm"
                />
                <p className="text-xs text-slate-400 mt-1">You'll get a notification in the bell at this time.</p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 text-white font-medium rounded-lg transition-all"
                style={{ background: "linear-gradient(135deg, #6366F1, #4F46E5)", opacity: saving ? 0.7 : 1 }}
              >
                {saving ? "Creating..." : "Create Task"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
