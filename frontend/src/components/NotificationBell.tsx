import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { EmptyState } from "./ui";

interface Notification {
  id: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export default function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ unread_count: number }>(`/notifications/unread-count?user_id=${user.id}`)
      .then((res) => setUnreadCount(res.unread_count))
      .catch(() => undefined);
  }, [user]);

  const toggle = async () => {
    if (!open && user) {
      const list = await apiFetch<Notification[]>(`/notifications?user_id=${user.id}`);
      setNotifications(list);
    }
    setOpen(!open);
  };

  const markRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  return (
    <div className="relative">
      <button
        onClick={toggle}
        className="relative rounded-lg px-2.5 py-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:shadow-2xl">
          {notifications.length === 0 && <EmptyState>No notifications</EmptyState>}
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.is_read && markRead(n.id)}
              className={`border-b border-slate-100 p-3 text-sm last:border-0 dark:border-slate-800 ${
                n.is_read ? "" : "cursor-pointer bg-blue-50 dark:bg-blue-950/30"
              }`}
            >
              <div className="text-slate-800 dark:text-slate-200">{n.message}</div>
              <div className="mt-1 text-[11px] text-slate-500">{new Date(n.created_at).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
