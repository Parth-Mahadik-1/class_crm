import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from "../services/notificationService";
import { formatNotificationTimestamp } from "../utils/theme";

const REFRESH_INTERVAL_MS = 60_000;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await fetchNotifications();
      setItems(data.notifications);
      setUnreadCount(data.unread_count);
      setError(null);
    } catch {
      setError("Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  async function handleMarkAllRead() {
    if (busy || unreadCount === 0) return;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          item.read_at ? item : { ...item, read_at: nowIso },
        ),
      );
      setUnreadCount(0);
    } catch {
      setError("Failed to mark notifications as read.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkOneRead(item: NotificationItem) {
    if (item.read_at) return;
    try {
      const res = await markNotificationRead(item.id);
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? res.notification : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Keep UI state quiet on transient single-item errors
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] text-[var(--crm-text-secondary)] shadow-sm transition-colors hover:bg-slate-50 hover:text-[var(--crm-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--crm-accent)]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[var(--crm-accent)] px-1 text-[10px] font-bold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="crm-panel-enter fixed left-4 right-4 top-16 z-50 rounded-xl border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[var(--crm-surface-border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--crm-text-primary)]">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--crm-accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--crm-accent)]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-accent-soft)] disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--crm-text-muted)]">
                Loading notifications...
              </div>
            ) : error ? (
              <div className="px-4 py-6 text-center text-xs text-rose-600">
                {error}
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell
                  className="mx-auto mb-2 h-6 w-6 text-slate-300"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[var(--crm-text-secondary)]">
                  All caught up
                </p>
                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                  No notifications right now.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !item.read_at;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleMarkOneRead(item)}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                      isUnread ? "bg-indigo-50/40" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          isUnread
                            ? "bg-[var(--crm-accent)]"
                            : "bg-transparent"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p
                            className={`truncate text-xs font-semibold ${
                              isUnread
                                ? "text-[var(--crm-text-primary)]"
                                : "text-[var(--crm-text-secondary)]"
                            }`}
                          >
                            {item.title}
                          </p>
                          <span className="shrink-0 text-[11px] text-[var(--crm-text-muted)]">
                            {formatNotificationTimestamp(item.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--crm-text-secondary)]">
                          {item.message}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
