import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { get, post } from "../api";
import { useAuth } from "../auth";
import type { NotificationItem } from "../types";
import { relativeTime } from "../constants";
import { PageHeader } from "../components/Layout";
import { AlertBox, EmptyState, Spinner } from "../components/ui";
import { Bell, Check } from "../components/Icons";

export default function Notifications() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    void get<{ notifications: NotificationItem[] }>("/api/notifications")
      .then((data) => setItems(data.notifications))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const markAll = async () => {
    await post("/api/notifications/read-all");
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    await refresh();
  };

  const open = async (item: NotificationItem) => {
    if (!item.isRead) {
      await post(`/api/notifications/${item.id}/read`).catch(() => {});
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      void refresh();
    }
    if (item.reportId) navigate(`/reports/${item.reportId}`);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        kicker="Inbox"
        title="Notifications"
        subtitle="Status changes, assignments, official remarks and moderation updates."
        actions={
          items.some((i) => !i.isRead) ? (
            <button onClick={() => void markAll()} className="cc-btn-secondary">
              <Check size={15} /> Mark all read
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <EmptyState title="Nothing here yet" body="Updates about your reports and assignments will appear here." />
      ) : (
        <div className="border-t border-oat/80 dark:border-night-600">
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => void open(item)}
              className={`group flex w-full items-start gap-4 border-b border-oat/80 px-1 py-4 text-left transition hover:bg-ivory/60 dark:border-night-600 dark:hover:bg-night-800/40 ${
                item.isRead ? "" : "bg-ivory/40 dark:bg-night-800/30"
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                  item.isRead
                    ? "border-oat text-ink-muted dark:border-night-600 dark:text-[#8b9a8e]"
                    : "border-brass/50 text-brass"
                }`}
              >
                <Bell size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`text-[13.5px] ${item.isRead ? "font-medium" : "font-semibold"} text-ink dark:text-[#f2f5ea]`}>
                    {item.title}
                  </span>
                  {!item.isRead && <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-label="Unread" />}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                  {item.body}
                </span>
                <span className="mt-1 block text-[10px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                  {relativeTime(item.createdAt)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <p className="mt-5 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
        Need the full record? Open any report from{" "}
        <Link to="/track" className="cc-link">
          Track issues
        </Link>
        .
      </p>
    </div>
  );
}
