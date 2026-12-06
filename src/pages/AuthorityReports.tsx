import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import { useAuth } from "../auth";
import { CATEGORIES, categoryLabel, relativeTime, statusLabel } from "../constants";
import type { AuthoritySummary, Report } from "../types";
import { PageHeader } from "../components/Layout";
import { AlertBox, Metric, PriorityPill, Spinner, StatusPill } from "../components/ui";
import { Alert, ArrowUpRight, Search, Shield } from "../components/Icons";

export default function AuthorityReports() {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [summary, setSummary] = useState<AuthoritySummary | null>(null);
  const [filters, setFilters] = useState({ status: "", category: "", priority: "", suspicious: false, q: "" });
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void get<AuthoritySummary>("/api/authority/summary").then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.category) params.set("category", filters.category);
    if (filters.priority) params.set("priority", filters.priority);
    if (filters.suspicious) params.set("suspicious", "1");
    if (filters.q) params.set("q", filters.q);
    if (scope === "mine" && user?.role === "officer") params.set("scope", "mine");
    setLoading(true);
    void get<{ reports: Report[] }>(`/api/authority/reports?${params.toString()}`)
      .then((data) => {
        setReports(data.reports);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [filters, scope, user?.role]);

  const openCount = useMemo(() => reports.filter((r) => r.status !== "resolved").length, [reports]);

  return (
    <div>
      <PageHeader
        kicker="Operations"
        title="Manage reports"
        subtitle={
          user?.role === "officer"
            ? "Reports assigned to you or your department. Update status, add official remarks and upload evidence."
            : "All reports in your scope. Assign departments, review suspicious submissions and reverse duplicate merges."
        }
        actions={
          user?.role !== "officer" ? (
            <Link to="/authority/departments" className="cc-btn-secondary">
              Departments
            </Link>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {summary && (
        <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
          <Metric label="In view" value={reports.length} hint={`${openCount} open`} />
          <Metric label="Assigned to me" value={summary.assignedToMe} />
          <Metric label="Resolved" value={summary.statusCounts.resolved ?? 0} accent />
          <Metric label="Suspicious" value={summary.suspicious} hint="Flagged for verification" />
        </div>
      )}

      <div className="grid gap-3 border-y border-oat/80 py-5 sm:grid-cols-2 lg:grid-cols-6 dark:border-night-600">
        <div className="lg:col-span-2">
          <label className="cc-label" htmlFor="q">
            Search
          </label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              id="q"
              className="cc-input !pl-9"
              placeholder="Ticket, title or address"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label className="cc-label" htmlFor="status">
            Status
          </label>
          <select id="status" className="cc-input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Any</option>
            {["submitted", "under_review", "assigned", "in_progress", "resolved", "reopened"].map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="cc-label" htmlFor="category">
            Category
          </label>
          <select id="category" className="cc-input" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
            <option value="">Any</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="cc-label" htmlFor="priority">
            Priority
          </label>
          <select id="priority" className="cc-input" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })}>
            <option value="">Any</option>
            {["critical", "high", "medium", "low"].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-[11.5px] font-medium text-ink-soft dark:text-[#a8b6ac]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-forest-500"
              checked={filters.suspicious}
              onChange={(e) => setFilters({ ...filters, suspicious: e.target.checked })}
            />
            Suspicious only
          </label>
          {user?.role === "officer" && (
            <div className="inline-flex overflow-hidden rounded-full border border-oat text-[10.5px] dark:border-night-600">
              {(["mine", "all"] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setScope(option)}
                  className={`flex-1 px-2.5 py-1.5 font-semibold uppercase tracking-[0.06em] transition ${
                    scope === option
                      ? "bg-bottle text-[#f2f0e4]"
                      : "text-ink-soft hover:bg-parchment dark:text-[#a9b6ac] dark:hover:bg-night-700"
                  }`}
                >
                  {option === "mine" ? "My queue" : "Department"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : reports.length === 0 ? (
        <div className="py-14 text-sm text-ink-muted dark:text-[#8b9a8e]">
          <Shield size={20} className="mb-2 text-forest-500" />
          No reports match these filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="cc-table min-w-[860px]">
            <thead>
              <tr>
                <th>Report</th>
                <th>Category</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Department / officer</th>
                <th>Flags</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id}>
                  <td>
                    <Link
                      to={`/reports/${report.id}`}
                      className="text-[13.5px] font-semibold text-ink hover:text-forest-700 dark:text-[#f2f5ea] dark:hover:text-sage"
                    >
                      {report.title}
                    </Link>
                    <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.08em] text-ink-muted dark:text-[#8b9a8e]">
                      {report.ticketNo} · {report.address ?? report.cityName} · {relativeTime(report.createdAt)}
                    </p>
                  </td>
                  <td className="text-[12px] text-ink-soft dark:text-[#a9b6ac]">{categoryLabel(report.category)}</td>
                  <td>
                    <StatusPill status={report.status} />
                  </td>
                  <td>
                    <PriorityPill priority={report.priorityLabel} />
                  </td>
                  <td className="text-[12px] text-ink-soft dark:text-[#a9b6ac]">
                    {report.departmentName ?? "—"}
                    <p className="text-[11px] text-ink-muted dark:text-[#8b9a8e]">{report.officerName ?? "Unassigned"}</p>
                  </td>
                  <td>
                    <div className="flex flex-col gap-1.5">
                      {report.isSuspicious && (
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8a2c20] dark:text-[#f0b3a8]">
                          <Alert size={10} /> Suspicious
                        </span>
                      )}
                      {report.duplicateCount > 0 && (
                        <span className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted dark:text-[#8b9a8e]">
                          +{report.duplicateCount} linked
                        </span>
                      )}
                      {!report.isSuspicious && report.duplicateCount === 0 && (
                        <span className="text-xs text-ink-muted/60">—</span>
                      )}
                    </div>
                  </td>
                  <td className="text-right">
                    <Link
                      to={`/reports/${report.id}`}
                      className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-forest-700 dark:text-sage"
                    >
                      Open <ArrowUpRight size={12} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
