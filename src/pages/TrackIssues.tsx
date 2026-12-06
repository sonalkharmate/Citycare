import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import type { Report } from "../types";
import { categoryLabel, relativeTime, statusLabel } from "../constants";
import { PageHeader } from "../components/Layout";
import { PriorityPill, Spinner, StatusPill } from "../components/ui";
import { Clock, MapPin, Search } from "../components/Icons";

const STAGES = ["submitted", "under_review", "assigned", "in_progress", "resolved"];

export default function TrackIssues() {
  const [mine, setMine] = useState<Report[]>([]);
  const [publicReports, setPublicReports] = useState<Report[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void Promise.all([
      get<{ reports: Report[] }>("/api/reports/mine")
        .then((d) => setMine(d.reports))
        .catch(() => setMine([])),
      get<{ reports: Report[] }>("/api/public/reports?limit=500")
        .then((d) => setPublicReports(d.reports))
        .catch(() => setPublicReports([])),
    ]).finally(() => setLoading(false));
  }, []);

  const all = useMemo(() => {
    const map = new Map<string, Report>();
    for (const report of [...mine, ...publicReports]) map.set(report.id, report);
    return [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [mine, publicReports]);

  const results = query.trim()
    ? all.filter((report) => {
        const haystack = `${report.ticketNo} ${report.title} ${report.address ?? ""} ${report.category}`.toLowerCase();
        return haystack.includes(query.trim().toLowerCase());
      })
    : mine;

  return (
    <div>
      <PageHeader
        kicker="Service record"
        title="Track an issue"
        subtitle="Search by ticket number, title or landmark. Your own reports include private ones; other results are public reports."
      />

      <div className="border-b border-oat/80 pb-6 dark:border-night-600">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            className="cc-input !rounded-full !py-3.5 !pl-11 text-[14px]"
            placeholder="e.g. CC-2026-000042 or 'pothole near school'"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search reports"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted dark:text-[#8b9a8e]">
          <span>{query ? `${results.length} matching report(s)` : `Showing your ${mine.length} report(s)`}</span>
          <span className="text-oat-dark">·</span>
          <span className="uppercase tracking-[0.08em]">{STAGES.map(statusLabel).join(" → ")} → Reopened</span>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div>
          {results.length === 0 && (
            <div className="border-b border-oat/80 py-12 text-sm text-ink-muted dark:border-night-600 dark:text-[#8b9a8e]">
              No reports found. Check the ticket number or{" "}
              <Link to="/report" className="cc-link">
                report a new issue
              </Link>
              .
            </div>
          )}
          {results.map((report) => {
            const stageIndex = STAGES.indexOf(report.status);
            return (
              <div
                key={report.id}
                className="border-b border-oat/80 py-6 dark:border-night-600"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-ink-muted dark:text-[#8b9a8e]">
                      {report.ticketNo}
                    </p>
                    <Link
                      to={`/reports/${report.id}`}
                      className="cc-serif mt-1 block text-[24px] leading-tight text-ink hover:text-forest-700 dark:text-[#f2f5ea] dark:hover:text-sage"
                    >
                      {report.title}
                    </Link>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                      <MapPin size={12} /> {report.address ?? report.cityName}
                      <span className="text-oat-dark">·</span> {categoryLabel(report.category)}
                      <span className="text-oat-dark">·</span> {relativeTime(report.createdAt)}
                      {report.isMine && (
                        <span className="rounded-full border border-forest-500/40 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-forest-700 dark:text-sage">
                          Your report
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusPill status={report.status} />
                    <PriorityPill priority={report.priorityLabel} />
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-1.5">
                  {STAGES.map((stage, index) => {
                    const done = stageIndex >= index && report.status !== "reopened";
                    return (
                      <div key={stage} className="flex-1">
                        <div
                          className={`h-[3px] rounded-full transition ${
                            done ? "bg-forest-500" : "bg-oat/80 dark:bg-night-600"
                          }`}
                        />
                        <p
                          className={`mt-1.5 hidden text-[9.5px] font-semibold uppercase tracking-[0.08em] sm:block ${
                            done ? "text-forest-700 dark:text-sage" : "text-ink-muted/70 dark:text-[#7d8c81]"
                          }`}
                        >
                          {statusLabel(stage)}
                        </p>
                      </div>
                    );
                  })}
                </div>
                {report.status === "reopened" && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-clay">
                    <Clock size={12} /> Reopened by the citizen — the department has been notified.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
