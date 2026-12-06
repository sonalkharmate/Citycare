import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import { useAuth } from "../auth";
import { ROLE_LABELS, categoryLabel, relativeTime } from "../constants";
import type { AuthoritySummary, NotificationItem, Report } from "../types";
import { AlertBox, EmptyState, Metric, PriorityPill, Spinner, StatusPill } from "../components/ui";
import { ArrowRight, ArrowUpRight, Bell, Check, Clock, MapPin, Plus, Shield, Users } from "../components/Icons";

export default function Dashboard() {
  const { user, profile } = useAuth();
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [queue, setQueue] = useState<Report[]>([]);
  const [summary, setSummary] = useState<AuthoritySummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAuthority = user && ["officer", "admin", "super_admin"].includes(user.role);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const tasks: Promise<void>[] = [
      get<{ notifications: NotificationItem[] }>("/api/notifications")
        .then((data) => {
          if (!cancelled) setNotifications(data.notifications.slice(0, 5));
        })
        .catch(() => {}),
    ];

    if (isAuthority) {
      tasks.push(
        get<AuthoritySummary>("/api/authority/summary")
          .then((data) => {
            if (!cancelled) setSummary(data);
          })
          .catch((err) => {
            if (!cancelled) setError(err.message);
          }),
        get<{ reports: Report[] }>(`/api/authority/reports${user?.role === "officer" ? "?scope=mine" : ""}`)
          .then((data) => {
            if (!cancelled) setQueue(data.reports.slice(0, 8));
          })
          .catch(() => {}),
      );
    } else {
      tasks.push(
        get<{ reports: Report[] }>("/api/reports/mine")
          .then((data) => {
            if (!cancelled) setMyReports(data.reports);
          })
          .catch((err) => {
            if (!cancelled) setError(err.message);
          }),
      );
    }

    void Promise.all(tasks).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthority, user?.role]);

  if (!user) return null;

  const pending = myReports.filter((r) => r.status !== "resolved");
  const resolved = myReports.filter((r) => r.status === "resolved");
  const openTotal = summary
    ? Object.entries(summary.statusCounts)
        .filter(([status]) => status !== "resolved")
        .reduce((sum, [, count]) => sum + count, 0)
    : 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <div className="mb-9 flex flex-wrap items-end justify-between gap-5 border-b border-oat/80 pb-7 dark:border-night-600">
        <div>
          <p className="cc-kicker">
            {ROLE_LABELS[user.role]} desk{profile?.cityName ? ` · ${profile.cityName}` : ""} · {today}
          </p>
          <h1 className="cc-serif mt-2 text-[34px] leading-[1.02] text-ink sm:text-[44px] dark:text-[#f2f5ea]">
            {greeting}, {user.fullName.split(" ")[0]}.
          </h1>
          <p className="mt-2 text-[13.5px] text-ink-soft dark:text-[#a9b6ac]">
            {user.role === "citizen"
              ? "Here is the latest on the issues you reported."
              : `City operations overview${profile?.cityName ? ` for ${profile.cityName}` : ""}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.role === "citizen" ? (
            <>
              <Link to="/report" className="cc-btn-primary">
                <Plus size={15} /> Report an issue
              </Link>
              <Link to="/track" className="cc-btn-secondary">
                Track issues
              </Link>
            </>
          ) : (
            <>
              <Link to="/authority/reports" className="cc-btn-primary">
                Manage reports <ArrowRight size={15} />
              </Link>
              <Link to="/authority/ai" className="cc-btn-secondary">
                <Shield size={15} /> AI & safeguards
              </Link>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : isAuthority && summary ? (
        <>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
            <Metric label="Open reports" value={openTotal} hint="Across your scope" accent />
            <Metric label="Resolved" value={summary.statusCounts.resolved ?? 0} hint="Closed with evidence" />
            <Metric label="Assigned to me" value={summary.assignedToMe} hint="Active assignments" />
            <Metric
              label="Avg. resolution"
              value={summary.avgResolutionDays ? `${summary.avgResolutionDays}d` : "—"}
              hint="Report to closure"
            />
          </div>

          <div className="mt-10 grid grid-cols-2 gap-x-8 gap-y-4 border-y border-oat/80 py-5 sm:grid-cols-3 dark:border-night-600">
            {[
              { label: "High / critical open", value: (summary.priorityCounts.high ?? 0) + (summary.priorityCounts.critical ?? 0) },
              { label: "Flagged suspicious", value: summary.suspicious },
              { label: "Active duplicate groups", value: summary.activeDuplicateGroups },
            ].map((item) => (
              <div key={item.label} className="flex items-baseline gap-2.5">
                <span className="cc-num text-[22px] leading-none text-ink dark:text-[#f2f5ea]">{item.value}</span>
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-9 grid min-w-0 gap-8 lg:grid-cols-[1.55fr_1fr]">
            <div className="min-w-0">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Priority queue</h2>
                <Link to="/authority/reports" className="cc-underline-link text-[12px]">
                  View all <ArrowUpRight size={13} />
                </Link>
              </div>
              {queue.length === 0 ? (
                <p className="border-t border-oat/80 py-8 text-sm text-ink-muted dark:border-night-600">
                  No reports in your queue yet.
                </p>
              ) : (
                <div className="overflow-x-auto border-t border-oat/80 dark:border-night-600">
                  <table className="cc-table">
                    <thead>
                      <tr>
                        <th>Report</th>
                        <th className="hidden sm:table-cell">Status</th>
                        <th className="hidden md:table-cell">Priority</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {queue.map((report) => (
                        <tr key={report.id}>
                          <td>
                            <Link
                              to={`/reports/${report.id}`}
                              className="text-[13.5px] font-semibold text-ink hover:text-forest-700 dark:text-[#f2f5ea] dark:hover:text-sage"
                            >
                              {report.title}
                            </Link>
                            <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.1em] text-ink-muted dark:text-[#8b9a8e]">
                              {report.ticketNo} · {categoryLabel(report.category)}
                            </p>
                          </td>
                          <td className="hidden sm:table-cell">
                            <StatusPill status={report.status} />
                          </td>
                          <td className="hidden md:table-cell">
                            <PriorityPill priority={report.priorityLabel} />
                          </td>
                          <td className="text-right">
                            <Link
                              to={`/reports/${report.id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-forest-700 dark:text-sage"
                            >
                              Open <ArrowRight size={12} />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-8">
              <div>
                <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Department load</h2>
                <ul className="mt-3 space-y-3 border-t border-oat/80 pt-4 dark:border-night-600">
                  {summary.departmentLoad.slice(0, 6).map((dept) => (
                    <li key={dept.id}>
                      <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                        <span className="truncate text-ink-soft dark:text-[#a9b6ac]">{dept.name}</span>
                        <span className="cc-num text-[14px] text-ink dark:text-[#e9efe7]">{dept.openReports}</span>
                      </div>
                      <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-oat/70 dark:bg-night-600">
                        <div
                          className="h-full rounded-full bg-forest-500/80"
                          style={{
                            width: `${Math.min(
                              100,
                              (dept.openReports /
                                Math.max(1, ...summary.departmentLoad.map((d) => d.openReports))) *
                                100,
                            )}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                  {summary.departmentLoad.length === 0 && (
                    <li className="text-sm text-ink-muted">No departments configured.</li>
                  )}
                </ul>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Notifications</h2>
                  <Link to="/notifications" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-forest-700 dark:text-sage">
                    All
                  </Link>
                </div>
                <ul className="mt-3 space-y-3 border-t border-oat/80 pt-4 dark:border-night-600">
                  {notifications.slice(0, 3).map((item) => (
                    <li key={item.id}>
                      <p className="text-[13px] font-semibold leading-snug text-ink dark:text-[#e9efe7]">{item.title}</p>
                      <p className="text-[11px] text-ink-muted dark:text-[#8b9a8e]">{relativeTime(item.createdAt)}</p>
                    </li>
                  ))}
                  {notifications.length === 0 && <li className="text-sm text-ink-muted">Nothing new.</li>}
                </ul>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
            <Metric label="Total reports" value={myReports.length} hint="Filed by you" accent />
            <Metric label="In progress" value={pending.length} hint="With the department" />
            <Metric label="Resolved" value={resolved.length} hint="Closed by the city" />
            <Metric
              label="Community support"
              value={myReports.reduce((sum, r) => sum + r.voteCount, 0)}
              hint="Upvotes received"
            />
          </div>

          <div className="mt-10 grid min-w-0 gap-10 lg:grid-cols-[1.6fr_1fr]">
            <div className="min-w-0">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Recent reports</h2>
                <Link to="/my-reports" className="cc-underline-link text-[12px]">
                  View all <ArrowUpRight size={13} />
                </Link>
              </div>

              {myReports.length === 0 ? (
                <EmptyState
                  title="Nothing reported yet"
                  body="Spot a pothole, an overflowing drain or a dark street? File it in two minutes and follow the response."
                  action={
                    <Link to="/report" className="cc-btn-primary">
                      <Plus size={15} /> Report an issue
                    </Link>
                  }
                />
              ) : (
                <div className="border-t border-oat/80 dark:border-night-600">
                  {myReports.slice(0, 5).map((report) => (
                    <Link
                      key={report.id}
                      to={`/reports/${report.id}`}
                      className="group grid grid-cols-[1fr_auto] items-center gap-3 border-b border-oat/80 py-4 transition hover:bg-ivory/60 dark:border-night-600 dark:hover:bg-night-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <StatusPill status={report.status} />
                          <span className="text-[10px] uppercase tracking-[0.1em] text-ink-muted dark:text-[#8b9a8e]">
                            {report.ticketNo}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-[14px] font-semibold text-ink group-hover:text-forest-700 dark:text-[#f2f5ea] dark:group-hover:text-sage">
                          {report.title}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                          {categoryLabel(report.category)} · {relativeTime(report.createdAt)}
                        </p>
                      </div>
                      <ArrowUpRight
                        size={15}
                        className="text-oat-dark transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest-700 dark:text-night-600"
                      />
                    </Link>
                  ))}
                </div>
              )}

              <div className="mt-10">
                <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">What happens next</h2>
                <ol className="mt-4 grid gap-4 border-t border-oat/80 pt-5 sm:grid-cols-2 dark:border-night-600">
                  {[
                    "The city team reviews your report and confirms the department.",
                    "An officer is assigned and the status changes to Assigned, then In Progress.",
                    "Resolution evidence is uploaded when the work is done.",
                    "You confirm the fix or reopen the issue with one click.",
                  ].map((line, index) => (
                    <li key={line} className="flex gap-3 text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                      <span className="cc-num mt-0.5 shrink-0 text-[13px] text-brass">0{index + 1}</span>
                      {line}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="min-w-0 space-y-8">
              <div>
                <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Quick actions</h2>
                <div className="mt-3 border-t border-oat/80 dark:border-night-600">
                  {[
                    { to: "/report", label: "Report an issue", icon: Plus },
                    { to: "/track", label: "Track a report", icon: Clock },
                    { to: "/map", label: "Open the city map", icon: MapPin },
                    { to: "/community", label: "Community reports", icon: Users },
                  ].map((action) => {
                    const Icon = action.icon;
                    return (
                      <Link
                        key={action.to}
                        to={action.to}
                        className="group flex items-center gap-3 border-b border-oat/80 py-3 text-[13px] font-medium text-ink-soft transition hover:text-ink dark:border-night-600 dark:text-[#a9b6ac] dark:hover:text-[#f2f5ea]"
                      >
                        <Icon size={15} className="text-forest-700/80 dark:text-sage/80" />
                        {action.label}
                        <ArrowRight
                          size={13}
                          className="ml-auto opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                        />
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Notifications</h2>
                  <Link to="/notifications" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-forest-700 dark:text-sage">
                    All
                  </Link>
                </div>
                {notifications.length === 0 ? (
                  <p className="mt-3 border-t border-oat/80 pt-4 text-sm text-ink-muted dark:border-night-600">
                    No notifications yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-4 border-t border-oat/80 pt-4 dark:border-night-600">
                    {notifications.map((item) => (
                      <li key={item.id} className="flex gap-2.5">
                        <Bell size={14} className="mt-1 shrink-0 text-brass" />
                        <div>
                          <p className="text-[12.5px] font-semibold leading-snug text-ink dark:text-[#e9efe7]">
                            {item.title}
                          </p>
                          <p className="line-clamp-2 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">{item.body}</p>
                          <p className="text-[10.5px] text-ink-muted/80">{relativeTime(item.createdAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-[16px] border border-brass/40 bg-parchment/40 p-4 dark:border-night-600 dark:bg-night-800/60">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-forest-700 dark:text-sage">
                  <Check size={12} /> About AI assistance
                </p>
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                  Priority scores, department suggestions and duplicate matches are transparent rules, reviewed by
                  authorities. They never mark work as resolved.{" "}
                  <Link to="/how-it-works" className="cc-link">
                    Read more
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
