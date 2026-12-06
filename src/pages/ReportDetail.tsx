import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, MEDIA_UNAVAILABLE_FALLBACK, api, get, loadAppConfig, patch, post } from "../api";
import { useAuth } from "../auth";
import { categoryLabel, formatDate, relativeTime, severityLabel } from "../constants";
import type { ReportDetail as Detail, Department, AiCapabilities } from "../types";
import CityMap from "../components/CityMap";
import Timeline from "../components/Timeline";
import { AlertBox, PriorityPill, Spinner, StatusPill } from "../components/ui";
import {
  Alert,
  ArrowRight,
  Camera,
  Check,
  Clock,
  MapPin,
  Mic,
  Shield,
  Sparkle,
  ThumbUp,
  Video,
} from "../components/Icons";

const STATUS_OPTIONS = [
  { value: "under_review", label: "Under review" },
  { value: "assigned", label: "Assigned" },
  { value: "in_progress", label: "In progress" },
  { value: "resolved", label: "Resolved" },
  { value: "reopened", label: "Reopened" },
];

export default function ReportDetail({ publicView = false }: { publicView?: boolean }) {
  const { id } = useParams();
  const { user, hasRole, refresh } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusForm, setStatusForm] = useState({ status: "under_review", note: "" });
  const [assignForm, setAssignForm] = useState({ departmentId: "", officerId: "", note: "" });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [officers, setOfficers] = useState<{ id: string; fullName: string; departmentId: string | null }[]>([]);
  const [feedback, setFeedback] = useState({ rating: 5, comment: "" });
  const [evidenceNote, setEvidenceNote] = useState("");
  const [mediaStorage, setMediaStorage] = useState<boolean | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<AiCapabilities | null>(null);

  const isAuthority = Boolean(user && ["officer", "admin", "super_admin"].includes(user.role));
  const canModerate = data?.permissions.canModerate ?? false;
  const canManageAssignments = hasRole("admin", "super_admin");

  const load = async () => {
    setLoading(true);
    try {
      const detail = await get<Detail>(`/api/reports/${id}`);
      setData(detail);
      setStatusForm({ status: detail.report.status === "resolved" ? "reopened" : "in_progress", note: "" });
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load this report.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    void loadAppConfig()
      .then((config) => {
        setMediaStorage(config.mediaStorage === true);
        setMediaNotice(config.mediaStorage ? null : config.mediaNotice || MEDIA_UNAVAILABLE_FALLBACK);
      })
      .catch(() => {
        setMediaStorage(false);
        setMediaNotice(MEDIA_UNAVAILABLE_FALLBACK);
      });
  }, []);

  useEffect(() => {
    if (isAuthority) {
      void get<{ departments: Department[] }>("/api/public/departments")
        .then((d) => setDepartments(d.departments))
        .catch(() => {});
      void get<{ officers: { id: string; fullName: string; departmentId: string | null }[] }>("/api/authority/officers")
        .then((d) => setOfficers(d.officers))
        .catch(() => {});
      void get<AiCapabilities>("/api/ai/capabilities")
        .then(setCapabilities)
        .catch(() => {});
    }
  }, [isAuthority]);

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-8"><Spinner label="Loading report…" /></div>;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <AlertBox tone="error">{error}</AlertBox>
        <Link to={publicView ? "/map" : "/dashboard"} className="cc-btn-secondary mt-4">
          Back
        </Link>
      </div>
    );
  }
  if (!data) return null;

  const { report, media, history, comments, evidence, ai, permissions } = data;
  const hrefBase = publicView && !user ? "/issues" : "/reports";

  const vote = async () => {
    if (!user) {
      navigate("/login", { state: { from: `/issues/${report.id}` } });
      return;
    }
    try {
      const result = await post<{ voted: boolean; voteCount?: number }>(`/api/reports/${report.id}/vote`);
      setData({
        ...data,
        report: { ...report, hasVoted: result.voted, voteCount: result.voteCount ?? report.voteCount },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to record your vote.");
    }
  };

  const submitComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: `/issues/${report.id}` } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await post(`/api/reports/${report.id}/comments`, { body: comment });
      setComment("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to post your comment.");
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await patch(`/api/authority/reports/${report.id}/status`, statusForm);
      setNotice(`Status updated to ${statusForm.status.replace("_", " ")}. The reporter has been notified.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update the status.");
    } finally {
      setBusy(false);
    }
  };

  const assign = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignForm.departmentId) {
      setError("Select a department.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await patch(`/api/authority/reports/${report.id}/assign`, {
        departmentId: assignForm.departmentId,
        officerId: assignForm.officerId || null,
        note: assignForm.note,
      });
      setNotice("Assignment saved. The department and reporter were notified.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to assign this report.");
    } finally {
      setBusy(false);
    }
  };

  const toggleSuspicious = async () => {
    setBusy(true);
    try {
      await patch(`/api/authority/reports/${report.id}/suspicious`, {
        isSuspicious: !report.isSuspicious,
        reason: report.isSuspicious ? "" : "Flagged by an administrator for verification.",
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update the review flag.");
    } finally {
      setBusy(false);
    }
  };

  const reviewAi = async (state: "approved" | "flagged") => {
    setBusy(true);
    try {
      await patch(`/api/ai/reports/${report.id}/review`, { state, note: state === "approved" ? "Reviewed by authority." : "Needs manual verification." });
      setNotice(`AI assist marked ${state}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to review the analysis.");
    } finally {
      setBusy(false);
    }
  };

  const rerunAi = async () => {
    setBusy(true);
    try {
      await post(`/api/ai/reports/${report.id}/analyze`);
      setNotice("Analysis re-run with the latest votes and nearby reports.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to re-run analysis.");
    } finally {
      setBusy(false);
    }
  };

  const mergeCandidate = async (candidateId: string) => {
    setBusy(true);
    try {
      await post(`/api/ai/merge`, { canonicalReportId: report.id, memberReportIds: [candidateId], note: "Merged by authority from report review" });
      setNotice("Report merged into this issue. The merge can be reversed from the merge group panel.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to merge the report.");
    } finally {
      setBusy(false);
    }
  };

  const reverseMerge = async (groupId: string) => {
    setBusy(true);
    try {
      await post(`/api/ai/merge/${groupId}/reverse`);
      setNotice("Merge reversed. The reports are active again.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to reverse the merge.");
    } finally {
      setBusy(false);
    }
  };

  const uploadEvidence = async (file: File) => {
    if (mediaStorage !== true) {
      setError(mediaNotice ?? MEDIA_UNAVAILABLE_FALLBACK);
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("note", evidenceNote);
      await api(`/api/media/evidence/${report.id}`, { method: "POST", formData: fd });
      setEvidenceNote("");
      setNotice("Resolution evidence uploaded and linked to the report.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to upload evidence.");
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    setBusy(true);
    try {
      await post(`/api/reports/${report.id}/reopen`, {});
      setNotice("Report reopened. The department has been notified.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to reopen the report.");
    } finally {
      setBusy(false);
    }
  };

  const submitFeedback = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await post(`/api/reports/${report.id}/feedback`, feedback);
      setNotice("Thank you — your feedback was recorded.");
      await refresh();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to record feedback.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={publicView ? "mx-auto max-w-[1180px] px-5 py-10 sm:px-8" : ""}>
      <nav className="mb-6 flex flex-wrap items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-muted dark:text-[#8b9a8e]">
        <Link to={publicView ? "/map" : "/dashboard"} className="transition hover:text-forest-700 dark:hover:text-sage">
          {publicView ? "City map" : "Dashboard"}
        </Link>
        <span className="text-oat-dark">/</span>
        <span className="text-forest-700 dark:text-sage">{report.ticketNo}</span>
      </nav>

      {notice && (
        <div className="mb-4">
          <AlertBox tone="success">{notice}</AlertBox>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr] lg:gap-10">
        <div className="space-y-8">
          <div className="border-b border-oat/80 pb-6 dark:border-night-600">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brass">{report.ticketNo}</p>
                <h1 className="mt-2 cc-serif text-[34px] leading-[1.03] text-ink sm:text-[42px] dark:text-[#f2f5ea]">{report.title}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted dark:text-[#8b9a8e]">
                  <MapPin size={13} /> {report.address ?? report.cityName}
                  <span>· {categoryLabel(report.category)}</span>
                  <span>· reported {relativeTime(report.createdAt)}</span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusPill status={report.status} />
                <PriorityPill priority={report.priorityLabel} />
              </div>
            </div>

            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft dark:text-[#a8b6ac]">
              {report.description}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button onClick={() => void vote()} className={`cc-btn-secondary !py-2 ${report.hasVoted ? "!border-forest-500 !text-forest-700 dark:!text-sage" : ""}`}>
                <ThumbUp size={16} /> {report.hasVoted ? "Supported" : "Support this report"} ({report.voteCount})
              </button>
              {permissions.canReopen && (
                <button onClick={() => void reopen()} disabled={busy} className="cc-btn-secondary !py-2">
                  <Clock size={16} /> Reopen issue
                </button>
              )}
              {report.mergedIntoId && (
                <span className="cc-chip bg-[#fbf3df] text-[#7a5a12] dark:bg-[#2a2314] dark:text-[#e8d39a]">
                  Merged into another report
                </span>
              )}
              {report.isSuspicious && (
                <span className="cc-chip bg-[#f6d8d3] text-[#8a2c20] dark:bg-[#3b1f1b] dark:text-[#f0b3a8]">
                  Flagged for review
                </span>
              )}
            </div>

            {report.duplicateCount > 0 && (
              <p className="mt-3 text-xs text-ink-muted dark:text-[#8b9a8e]">
                {report.duplicateCount} similar report(s) linked to this issue. {report.duplicateCount === 1 ? "Its" : "Their"}{" "}
                reporters are following updates here.
              </p>
            )}
          </div>

          {(media.length > 0 || evidence.length > 0) && (
            <div className="cc-card p-5">
              <h2 className="cc-serif text-[22px]">Evidence</h2>
              {mediaStorage === false && (
                <div className="mt-3">
                  <AlertBox tone="warning">{mediaNotice}</AlertBox>
                </div>
              )}
              {media.length > 0 && (
                <>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Reported by citizen</p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {media.map((item) => (
                      <div key={item.id} className="overflow-hidden rounded-xl border border-oat dark:border-night-600">
                        {mediaStorage === true && item.kind === "photo" ? (
                          <a href={item.url} target="_blank" rel="noreferrer">
                            <img src={item.url} alt={item.caption ?? "Reported issue"} className="h-48 w-full object-cover" loading="lazy" />
                          </a>
                        ) : mediaStorage === true && item.kind === "video" ? (
                          <video src={item.url} controls className="h-48 w-full bg-black object-contain" preload="metadata" />
                        ) : mediaStorage === true ? (
                          <div className="flex h-24 items-center gap-2 px-3">
                            <Mic size={18} className="text-forest-600 dark:text-sage" />
                            <audio src={item.url} controls className="w-full" preload="none" />
                          </div>
                        ) : null}
                        <p className="px-3 py-2 text-xs capitalize text-ink-muted">{item.kind} · {formatDate(item.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {evidence.length > 0 && (
                <>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Resolution evidence (official)</p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {evidence.map((item) => (
                      <div key={item.id} className="overflow-hidden rounded-xl border border-forest-200 dark:border-[#2b4530]">
                        {mediaStorage === true && item.kind === "photo" ? (
                          <a href={item.url} target="_blank" rel="noreferrer">
                            <img src={item.url} alt={item.note ?? "Resolution evidence"} className="h-48 w-full object-cover" loading="lazy" />
                          </a>
                        ) : mediaStorage === true ? (
                          <video src={item.url} controls className="h-48 w-full bg-black object-contain" preload="metadata" />
                        ) : null}
                        <div className="px-3 py-2">
                          <p className="text-xs text-ink-muted">{item.uploadedBy} · {formatDate(item.createdAt)}</p>
                          {item.note && <p className="mt-0.5 text-xs text-ink-soft dark:text-[#a8b6ac]">{item.note}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <p className="mt-3 text-[11px] text-ink-muted dark:text-[#8b9a8e]">
                Evidence shows what was uploaded. Automated before/after image comparison is not configured on this
                deployment and is not claimed.
              </p>
            </div>
          )}

          <div className="cc-card p-5">
            <h2 className="cc-serif text-[22px]">Status timeline</h2>
            <p className="mb-4 mt-1 text-xs text-ink-muted dark:text-[#8b9a8e]">
              Every change is recorded with the actor and the official note.
            </p>
            <Timeline history={history} />
          </div>

          <div className="cc-card p-5">
            <h2 className="cc-serif text-[22px]">Discussion ({comments.length})</h2>
            <div className="mt-3 space-y-3">
              {comments.length === 0 && <p className="text-sm text-ink-muted">No comments yet.</p>}
              {comments.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 ${
                    item.isOfficial
                      ? "border-forest-200 bg-forest-50/70 dark:border-[#2b4530] dark:bg-[#16231a]"
                      : "border-oat dark:border-night-600"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-ink dark:text-[#e7ece5]">{item.authorName}</span>
                    {item.isOfficial && (
                      <span className="cc-chip bg-forest-500 text-white">
                        <Shield size={11} /> Official
                      </span>
                    )}
                    <span className="text-ink-muted dark:text-[#8b9a8e]">{relativeTime(item.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-ink-soft dark:text-[#a8b6ac]">{item.body}</p>
                </div>
              ))}
            </div>

            <form onSubmit={submitComment} className="mt-4">
              <label className="cc-label" htmlFor="comment">
                {canModerate ? "Add an official remark" : "Add supporting information"}
              </label>
              <textarea
                id="comment"
                className="cc-input resize-y"
                rows={3}
                maxLength={1000}
                required
                minLength={2}
                placeholder={canModerate ? "Official note visible to citizens on this report…" : "Add context, a landmark or an update…"}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-ink-muted">Abusive language and spam are rejected by moderation.</span>
                <button type="submit" disabled={busy} className="cc-btn-primary !py-2">
                  Post
                </button>
              </div>
            </form>
          </div>

          {report.status === "resolved" && report.isMine && (
            <form onSubmit={submitFeedback} className="cc-card p-5">
              <h2 className="cc-serif text-[22px]">Was this resolved properly?</h2>
              <p className="mt-1 text-sm text-ink-soft dark:text-[#a8b6ac]">
                Your confirmation is recorded separately from the department&apos;s claim. If work is incomplete, reopen the
                report instead.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select
                  className="cc-input !w-auto"
                  value={feedback.rating}
                  onChange={(e) => setFeedback({ ...feedback, rating: Number(e.target.value) })}
                  aria-label="Rating"
                >
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>
                      {rating} star{rating > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
                <input
                  className="cc-input flex-1"
                  placeholder="Optional comment"
                  value={feedback.comment}
                  onChange={(e) => setFeedback({ ...feedback, comment: e.target.value })}
                />
                <button type="submit" disabled={busy} className="cc-btn-primary !py-2">
                  Submit feedback
                </button>
              </div>
              {data.feedback && (
                <p className="mt-2 text-xs text-ink-muted">
                  Recorded feedback: {data.feedback.rating}/5{data.feedback.comment ? ` — ${data.feedback.comment}` : ""}
                </p>
              )}
            </form>
          )}
        </div>

        <div className="space-y-6">
          <div className="cc-card p-5">
            <h2 className="cc-serif text-[22px]">Location</h2>
            <div className="mt-3">
              <CityMap reports={[report]} center={[report.lat, report.lng]} zoom={16} height="220px" baseHref={hrefBase} />
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">City</dt>
                <dd>{report.cityName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Coordinates</dt>
                <dd className="font-mono text-xs">{report.lat.toFixed(5)}, {report.lng.toFixed(5)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Severity</dt>
                <dd>{severityLabel[report.severity]}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Visibility</dt>
                <dd>{report.isPublic ? "Public" : "Private"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Department</dt>
                <dd className="text-right">{report.departmentName ?? "Not assigned"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Officer</dt>
                <dd className="text-right">{report.officerName ?? "Not assigned"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Reporter</dt>
                <dd className="text-right">{report.reporterName}</dd>
              </div>
              {report.resolvedAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Resolved</dt>
                  <dd className="text-right">{formatDate(report.resolvedAt)}</dd>
                </div>
              )}
            </dl>
          </div>

          {ai && (
            <div className="cc-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="cc-serif text-[22px]">AI analysis</h2>
                <span
                  className={`cc-chip ${
                    ai.reviewState === "approved"
                      ? "bg-forest-100 text-forest-700 dark:bg-[#1d3320] dark:text-[#a9d6a9]"
                      : ai.reviewState === "flagged"
                        ? "bg-[#f6d8d3] text-[#8a2c20] dark:bg-[#3b1f1b] dark:text-[#f0b3a8]"
                        : "bg-oat text-ink-soft dark:bg-night-600 dark:text-[#cfd8cd]"
                  }`}
                >
                  {ai.reviewState}
                </span>
              </div>
              <p className="mt-1 text-[11px] uppercase tracking-wide text-ink-muted">
                Priority {ai.priorityScore}/100 · {ai.priorityLabel}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft dark:text-[#a8b6ac]">{ai.summary}</p>

              <div className="mt-3 space-y-1.5">
                {ai.factors.map((factor) => (
                  <div key={factor.label} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-soft dark:text-[#a8b6ac]">{factor.label}</span>
                      <span className="font-semibold">+{factor.value}</span>
                    </div>
                    <p className="text-[11px] text-ink-muted dark:text-[#8b9a8e]">{factor.detail}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-xl bg-cream/70 p-3 text-xs dark:bg-night-700/60">
                <p className="font-semibold">Department suggestion</p>
                <p className="text-ink-soft dark:text-[#a8b6ac]">
                  {ai.departmentName ?? "No match"} · confidence {Math.round(ai.departmentConfidence * 100)}%
                </p>
              </div>

              {ai.duplicateCandidates.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Duplicate candidates</p>
                  <ul className="mt-1 space-y-1 text-xs">
                    {ai.duplicateCandidates.map((c) => (
                      <li key={c.reportId} className="flex justify-between gap-2">
                        <Link to={`${hrefBase}/${c.reportId}`} className="cc-link truncate">
                          {c.title}
                        </Link>
                        <span className="flex shrink-0 items-center gap-2 text-ink-muted">
                          {Math.round(c.score * 100)}% · {c.distanceMetres} m
                          {canManageAssignments && (
                            <button
                              onClick={() => void mergeCandidate(c.reportId)}
                              disabled={busy}
                              className="rounded-md border border-oat px-1.5 py-0.5 text-[10px] font-semibold hover:border-forest-500 dark:border-night-600"
                            >
                              Merge
                            </button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {ai.duplicateGroups.length > 0 && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Merge groups</p>
                  {ai.duplicateGroups.map((group) => (
                    <div key={group.id} className="rounded-xl border border-oat p-2.5 text-xs dark:border-night-600">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold capitalize">{group.mode} merge</span>
                        <span className={group.status === "active" ? "text-forest-600 dark:text-sage" : "text-[#a3483a]"}>
                          {group.status}
                        </span>
                      </div>
                      <p className="text-ink-muted">
                        {group.memberCount} member(s) · confidence {Math.round(group.confidence * 100)}%
                      </p>
                      {group.members.length > 0 && (
                        <ul className="mt-1 space-y-0.5">
                          {group.members.map((member) => (
                            <li key={member.reportId}>
                              <Link to={`${hrefBase}/${member.reportId}`} className="cc-link">
                                {member.ticketNo} · {member.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                      {group.status === "active" && canModerate && (
                        <button onClick={() => void reverseMerge(group.id)} disabled={busy} className="cc-btn-secondary mt-2 !px-2 !py-1 !text-[11px]">
                          Reverse merge
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-3 text-[11px] leading-relaxed text-ink-muted dark:text-[#8b9a8e]">{ai.analysisNote}</p>

              {canModerate && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => void reviewAi("approved")} disabled={busy} className="cc-btn-secondary !px-2.5 !py-1.5 !text-xs">
                    <Check size={14} /> Approve analysis
                  </button>
                  <button onClick={() => void reviewAi("flagged")} disabled={busy} className="cc-btn-secondary !px-2.5 !py-1.5 !text-xs">
                    <Alert size={14} /> Flag for review
                  </button>
                  <button onClick={() => void rerunAi()} disabled={busy} className="cc-btn-ghost !px-2 !py-1.5 !text-xs">
                    <Sparkle size={14} /> Re-run
                  </button>
                </div>
              )}
            </div>
          )}

          {capabilities && (
            <div className="rounded-2xl border border-oat bg-white/70 p-4 text-xs dark:border-night-600 dark:bg-night-800/70">
              <p className="font-semibold text-ink dark:text-[#e7ece5]">AI availability on this deployment</p>
              <ul className="mt-2 space-y-1.5">
                {capabilities.live.map((item) => (
                  <li key={item.key} className="flex gap-1.5">
                    <Check size={13} className="mt-0.5 shrink-0 text-forest-600 dark:text-sage" /> {item.label}
                  </li>
                ))}
                {capabilities.unavailable.map((item) => (
                  <li key={item.key} className="flex gap-1.5 text-ink-muted dark:text-[#8b9a8e]">
                    <Alert size={13} className="mt-0.5 shrink-0" /> {item.label} — {item.status.replace("_", " ")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canModerate && (
            <div className="cc-card p-5">
              <h2 className="cc-serif text-[22px]">Authority actions</h2>

              <form onSubmit={updateStatus} className="mt-3 space-y-2">
                <label className="cc-label" htmlFor="status">
                  Update status
                </label>
                <select
                  id="status"
                  className="cc-input"
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                >
                  {STATUS_OPTIONS.filter((option) => option.value !== report.status).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <textarea
                  className="cc-input"
                  rows={2}
                  maxLength={1000}
                  placeholder="Official note for the timeline and the citizen"
                  value={statusForm.note}
                  onChange={(e) => setStatusForm({ ...statusForm, note: e.target.value })}
                />
                <button type="submit" disabled={busy} className="cc-btn-primary w-full !py-2">
                  Save status
                </button>
              </form>

              {canManageAssignments && (
                <form onSubmit={assign} className="mt-5 space-y-2 border-t border-oat pt-4 dark:border-night-600">
                  <label className="cc-label" htmlFor="department">
                    Assign to department
                  </label>
                  <select
                    id="department"
                    className="cc-input"
                    value={assignForm.departmentId || report.departmentId || ""}
                    onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}
                  >
                    <option value="">Select department</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                  <label className="cc-label" htmlFor="officer">
                    Officer (optional)
                  </label>
                  <select
                    id="officer"
                    className="cc-input"
                    value={assignForm.officerId}
                    onChange={(e) => setAssignForm({ ...assignForm, officerId: e.target.value })}
                  >
                    <option value="">Unassigned — department queue</option>
                    {officers
                      .filter((o) => !assignForm.departmentId || o.departmentId === assignForm.departmentId)
                      .map((officer) => (
                        <option key={officer.id} value={officer.id}>
                          {officer.fullName}
                        </option>
                      ))}
                  </select>
                  <button type="submit" disabled={busy} className="cc-btn-secondary w-full !py-2">
                    Assign / reassign
                  </button>
                </form>
              )}

              <div className="mt-5 border-t border-oat pt-4 dark:border-night-600">
                <label className="cc-label">Upload resolution evidence</label>
                {mediaStorage === false ? (
                  <AlertBox tone="warning">{mediaNotice}</AlertBox>
                ) : (
                  <>
                    <input
                      type="text"
                      className="cc-input mb-2"
                      placeholder="Short note (optional)"
                      value={evidenceNote}
                      onChange={(e) => setEvidenceNote(e.target.value)}
                      disabled={mediaStorage !== true}
                    />
                    <label className={`cc-btn-secondary w-full ${mediaStorage === true ? "cursor-pointer" : "pointer-events-none opacity-60"}`}>
                      <Camera size={16} /> Choose photo or video
                      {mediaStorage === true && (
                        <input
                          type="file"
                          accept="image/*,video/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void uploadEvidence(file);
                            e.target.value = "";
                          }}
                        />
                      )}
                    </label>
                    {evidence.some((item) => item.kind === "video") && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-muted">
                        <Video size={12} /> Video evidence is playable above.
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="mt-5 border-t border-oat pt-4 dark:border-night-600">
                <button onClick={() => void toggleSuspicious()} disabled={busy} className="cc-btn-secondary w-full !py-2">
                  <Alert size={15} /> {report.isSuspicious ? "Clear suspicious flag" : "Flag as suspicious"}
                </button>
                {report.suspiciousReason && <p className="mt-1 text-[11px] text-ink-muted">{report.suspiciousReason}</p>}
              </div>
            </div>
          )}

          {!canModerate && (
            <div className="rounded-2xl border border-oat bg-white/70 p-4 text-xs leading-relaxed text-ink-soft dark:border-night-600 dark:bg-night-800/70 dark:text-[#a8b6ac]">
              <p className="font-semibold text-ink dark:text-[#e7ece5]">How this report moves</p>
              <p className="mt-1">
                Officers can only change status for reports assigned to them or their department. Only a human authority can
                mark a report resolved, and that action is recorded in the timeline.
              </p>
              <Link to="/how-it-works" className="cc-link mt-2 inline-flex items-center gap-1">
                Read the workflow <ArrowRight size={12} />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
