import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { get, post, ApiError } from "../api";
import { useAuth } from "../auth";
import type { City, Report } from "../types";
import { AlertBox, EmptyState, Spinner, StatusPill } from "../components/ui";
import { categoryLabel, relativeTime } from "../constants";
import { ThumbUp, Users } from "../components/Icons";

export default function Community({ publicView = false }: { publicView?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [reports, setReports] = useState<Report[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [cityId, setCityId] = useState("");
  const [sort, setSort] = useState<"recent" | "votes">("recent");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void get<{ cities: City[] }>("/api/public/cities")
      .then((data) => setCities(data.cities))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ sort });
    if (cityId) params.set("cityId", cityId);
    setLoading(true);
    void get<{ reports: Report[] }>(`/api/public/feed?${params.toString()}`)
      .then((data) => {
        setReports(data.reports);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [cityId, sort]);

  const vote = async (report: Report) => {
    if (!user) {
      navigate("/login", { state: { from: "/community" } });
      return;
    }
    setBusyId(report.id);
    try {
      const result = await post<{ voted: boolean; voteCount?: number }>(`/api/reports/${report.id}/vote`);
      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id
            ? { ...r, hasVoted: result.voted, voteCount: result.voteCount ?? r.voteCount + (result.voted ? 1 : -1) }
            : r,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to record your vote.");
    } finally {
      setBusyId(null);
    }
  };

  const hrefBase = publicView && !user ? "/issues" : "/reports";

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-oat/80 pb-7 dark:border-night-600">
        <div>
          <p className="cc-kicker">Community</p>
          <h1 className="cc-serif mt-2 text-[36px] leading-none text-ink sm:text-[46px] dark:text-[#f2f5ea]">
            What your neighbours are reporting
          </h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            Upvote an existing report instead of filing a duplicate. Support helps authorities see how widely an issue is
            felt.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="cc-input !w-auto" value={cityId} onChange={(e) => setCityId(e.target.value)} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="inline-flex overflow-hidden rounded-full border border-oat dark:border-night-600">
            {(["recent", "votes"] as const).map((option) => (
              <button
                key={option}
                onClick={() => setSort(option)}
                className={`px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition ${
                  sort === option
                    ? "bg-bottle text-[#f2f0e4]"
                    : "bg-transparent text-ink-soft hover:bg-parchment dark:text-[#a9b6ac] dark:hover:bg-night-700"
                }`}
              >
                {option === "recent" ? "Newest" : "Most supported"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {!user && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-oat/80 py-4 text-[13px] dark:border-night-600">
          <p className="text-ink-soft dark:text-[#a9b6ac]">
            Sign in to upvote and comment. Reading public reports is open to everyone.
          </p>
          <div className="flex gap-2">
            <Link to="/login" className="cc-btn-secondary !py-2">
              Sign in
            </Link>
            <Link to="/register" className="cc-btn-primary !py-2">
              Sign up
            </Link>
          </div>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading community reports…" />
      ) : reports.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No public reports yet"
            body="Once citizens start reporting, their public issues will appear here for the community to support."
            action={
              <Link to="/report" className="cc-btn-primary">
                Report the first issue
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-2 grid gap-10 lg:grid-cols-[1.8fr_1fr]">
          <div>
            {reports.map((report, index) => (
              <article
                key={report.id}
                className="group grid grid-cols-[36px_1fr] gap-x-4 border-b border-oat/80 py-6 dark:border-night-600 sm:grid-cols-[48px_1fr_auto]"
              >
                <span className="cc-num pt-1 text-[13px] text-brass">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusPill status={report.status} />
                    <span className="text-[10px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                      {report.ticketNo}
                    </span>
                  </div>
                  <h2 className="cc-serif mt-1.5 text-[24px] leading-[1.12] text-ink dark:text-[#f2f5ea]">
                    <Link to={`${hrefBase}/${report.id}`} className="hover:text-forest-700 dark:hover:text-sage">
                      {report.title}
                    </Link>
                  </h2>
                  <p className="mt-1.5 line-clamp-2 max-w-2xl text-[13px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                    {report.description}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted dark:text-[#8b9a8e]">
                    <span className="font-semibold uppercase tracking-[0.08em] text-forest-700/80 dark:text-sage/80">
                      {categoryLabel(report.category)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users size={12} /> {report.commentCount} comments
                    </span>
                    <span>{relativeTime(report.createdAt)}</span>
                  </div>
                </div>
                <div className="col-start-2 mt-3 sm:col-start-3 sm:mt-0 sm:pl-4">
                  <button
                    onClick={() => void vote(report)}
                    disabled={busyId === report.id}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[11.5px] font-semibold transition ${
                      report.hasVoted
                        ? "border-forest-500/60 bg-forest-50 text-forest-700 dark:bg-night-700 dark:text-sage"
                        : "border-oat text-ink-soft hover:border-forest-500/60 hover:text-forest-700 dark:border-night-600 dark:text-[#a9b6ac]"
                    }`}
                    aria-pressed={report.hasVoted}
                  >
                    <ThumbUp size={13} /> {report.voteCount}
                  </button>
                </div>
              </article>
            ))}
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-28 rounded-[20px] border border-brass/40 bg-parchment/40 p-6 dark:border-night-600 dark:bg-night-800/50">
              <p className="cc-kicker">Why support matters</p>
              <p className="cc-serif mt-3 text-[26px] leading-tight text-ink dark:text-[#f2f5ea]">
                One issue, one record.
              </p>
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                Ten neighbours supporting a report tells the department more than ten separate tickets. CityCare links
                duplicates under the original report so nothing is lost.
              </p>
              <ul className="mt-5 space-y-2.5 border-t border-oat/80 pt-4 text-[12px] text-ink-soft dark:border-night-600 dark:text-[#a9b6ac]">
                {[
                  "Support is counted once per account.",
                  "Duplicates are merged, never silently deleted.",
                  "Every merge can be reversed by an administrator.",
                ].map((line) => (
                  <li key={line} className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brass" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
