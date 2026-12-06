import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import type { Report } from "../types";
import { STATUSES, statusLabel } from "../constants";
import ReportCard from "../components/ReportCard";
import { AlertBox, EmptyState, Spinner } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { Plus, Search } from "../components/Icons";

export default function MyReports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    void get<{ reports: Report[] }>("/api/reports/mine")
      .then((data) => setReports(data.reports))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = reports.filter((report) => {
    if (status && report.status !== status) return false;
    if (query) {
      const haystack = `${report.title} ${report.ticketNo} ${report.address ?? ""}`.toLowerCase();
      if (!haystack.includes(query.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div>
      <PageHeader
        kicker="Citizen record"
        title="My reports"
        subtitle="Every report you have filed, with its current status and public support."
        actions={
          <Link to="/report" className="cc-btn-primary">
            <Plus size={15} /> New report
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-oat/80 pb-3 dark:border-night-600">
        {[{ key: "", label: "All", count: reports.length }, ...STATUSES.map((s) => ({
          key: s,
          label: statusLabel(s),
          count: reports.filter((r) => r.status === s).length,
        }))].map((tab) => (
          <button
            key={tab.key || "all"}
            onClick={() => setStatus(tab.key)}
            className={`relative pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
              status === tab.key
                ? "text-ink dark:text-[#f2f5ea]"
                : "text-ink-muted hover:text-ink dark:text-[#8b9a8e] dark:hover:text-[#e9efe7]"
            }`}
          >
            {tab.label} <span className="ml-1 text-[10px] text-brass">{tab.count}</span>
            {status === tab.key && <span className="absolute inset-x-0 -bottom-px h-px bg-ink dark:bg-sage" />}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            className="cc-input !w-56 !py-2 !pl-9"
            placeholder="Search ticket or title"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search my reports"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={reports.length ? "No reports match this filter" : "No reports yet"}
          body={
            reports.length
              ? "Try a different status or clear the search."
              : "Report a civic problem in your neighbourhood and it will show up here with a live status timeline."
          }
          action={
            <Link to="/report" className="cc-btn-primary">
              Report an issue
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}
