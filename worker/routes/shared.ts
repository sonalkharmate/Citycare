import type { Env, Role, SessionUser } from "../env";
import { HttpError, nowIso } from "../lib";

export interface ReportRow {
  id: string;
  ticket_no: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  status: string;
  priority_label: string;
  priority_score: number;
  city_id: string;
  city_name: string;
  department_id: string | null;
  department_name: string | null;
  reporter_id: string;
  reporter_name: string;
  address: string | null;
  lat: number;
  lng: number;
  is_public: number;
  is_suspicious: number;
  suspicious_reason: string | null;
  merged_into_id: string | null;
  duplicate_count: number;
  reopened_count: number;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  vote_count?: number;
  comment_count?: number;
  has_voted?: number;
  officer_name?: string | null;
}

export const REPORT_SELECT = `
  SELECT r.*, c.name AS city_name, d.name AS department_name, u.full_name AS reporter_name,
         (SELECT COUNT(*) FROM votes v WHERE v.report_id = r.id) AS vote_count,
         (SELECT COUNT(*) FROM comments cm WHERE cm.report_id = r.id AND cm.is_hidden = 0) AS comment_count,
         (SELECT a.officer_id FROM assignments a WHERE a.report_id = r.id AND a.is_active = 1 LIMIT 1) AS officer_id,
         (SELECT u2.full_name FROM assignments a2 JOIN users u2 ON u2.id = a2.officer_id
            WHERE a2.report_id = r.id AND a2.is_active = 1 LIMIT 1) AS officer_name
    FROM reports r
    JOIN cities c ON c.id = r.city_id
    LEFT JOIN departments d ON d.id = r.department_id
    JOIN users u ON u.id = r.reporter_id`;

export function mapReport(row: any, viewer?: SessionUser | null) {
  return {
    id: row.id,
    ticketNo: row.ticket_no,
    title: row.title,
    description: row.description,
    category: row.category,
    severity: row.severity,
    status: row.status,
    priorityLabel: row.priority_label,
    priorityScore: row.priority_score,
    cityId: row.city_id,
    cityName: row.city_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    reporterId: row.reporter_id,
    reporterName: row.reporter_name,
    officerId: row.officer_id ?? null,
    officerName: row.officer_name ?? null,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    isPublic: Boolean(row.is_public),
    isSuspicious: Boolean(row.is_suspicious),
    suspiciousReason: row.suspicious_reason,
    mergedIntoId: row.merged_into_id,
    duplicateCount: row.duplicate_count,
    reopenedCount: row.reopened_count,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    voteCount: Number(row.vote_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    hasVoted: viewer ? Boolean(row.has_voted) : false,
    isMine: viewer ? viewer.id === row.reporter_id : false,
  };
}

export function isAuthority(user: SessionUser | null): boolean {
  return Boolean(user && (user.role === "officer" || user.role === "admin" || user.role === "super_admin"));
}

export async function loadReport(env: Env, id: string, viewer?: SessionUser | null): Promise<ReportRow> {
  const row = await env.DB.prepare(`${REPORT_SELECT} WHERE r.id = ?`).bind(id).first<ReportRow>();
  if (!row) throw new HttpError(404, "Report not found.");
  if (viewer) {
    const vote = await env.DB.prepare(`SELECT 1 AS v FROM votes WHERE report_id = ? AND user_id = ?`)
      .bind(id, viewer.id)
      .first<{ v: number }>();
    row.has_voted = vote ? 1 : 0;
  }
  return row;
}

export function assertCanView(row: ReportRow, viewer: SessionUser | null) {
  if (viewer && isAuthority(viewer)) {
    if (viewer.role === "super_admin" || !viewer.cityId || viewer.cityId === row.city_id) return;
    throw new HttpError(403, "This report belongs to another city.");
  }
  if (viewer && viewer.id === row.reporter_id) return;
  if (row.is_public === 1 && !row.merged_into_id) return;
  if (!viewer) throw new HttpError(401, "This report is private. Sign in to view it.");
  throw new HttpError(403, "This report is private.");
}

export async function loadMedia(env: Env, reportId: string) {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, mime_type, size_bytes, caption, created_at FROM report_media WHERE report_id = ? ORDER BY created_at`,
  )
    .bind(reportId)
    .all<any>();
  return results.map((m) => ({
    id: m.id,
    kind: m.kind,
    mimeType: m.mime_type,
    sizeBytes: m.size_bytes,
    caption: m.caption,
    createdAt: m.created_at,
    url: `/api/media/${m.id}`,
  }));
}

export async function loadEvidence(env: Env, reportId: string) {
  const { results } = await env.DB.prepare(
    `SELECT e.id, e.mime_type, e.kind, e.note, e.created_at, u.full_name AS uploaded_by
       FROM resolution_evidence e JOIN users u ON u.id = e.uploaded_by
      WHERE e.report_id = ? ORDER BY e.created_at`,
  )
    .bind(reportId)
    .all<any>();
  return results.map((e) => ({
    id: e.id,
    mimeType: e.mime_type,
    kind: e.kind,
    note: e.note,
    uploadedBy: e.uploaded_by,
    createdAt: e.created_at,
    url: `/api/media/evidence/${e.id}`,
  }));
}

export async function loadHistory(env: Env, reportId: string) {
  const { results } = await env.DB.prepare(
    `SELECT h.id, h.from_status, h.to_status, h.note, h.created_at, h.actor_role, u.full_name AS actor_name
       FROM report_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.report_id = ? ORDER BY h.created_at ASC`,
  )
    .bind(reportId)
    .all<any>();
  return results.map((h) => ({
    id: h.id,
    fromStatus: h.from_status,
    toStatus: h.to_status,
    note: h.note,
    actorName: h.actor_name ?? "CityCare",
    actorRole: h.actor_role,
    createdAt: h.created_at,
  }));
}

export async function loadComments(env: Env, reportId: string, viewer: SessionUser | null) {
  const { results } = await env.DB.prepare(
    `SELECT cm.id, cm.body, cm.is_official, cm.created_at, cm.user_id, u.full_name AS author_name, u.role AS author_role
       FROM comments cm JOIN users u ON u.id = cm.user_id
      WHERE cm.report_id = ? AND cm.is_hidden = 0
      ORDER BY cm.created_at ASC`,
  )
    .bind(reportId)
    .all<any>();
  return results.map((c) => ({
    id: c.id,
    body: c.body,
    isOfficial: Boolean(c.is_official),
    createdAt: c.created_at,
    authorName: c.author_name,
    authorRole: c.author_role,
    isMine: viewer ? viewer.id === c.user_id : false,
  }));
}

export async function loadAi(env: Env, reportId: string) {
  const row = await env.DB.prepare(
    `SELECT a.*, d.name AS department_name, u.full_name AS reviewer_name
       FROM ai_analysis a
       LEFT JOIN departments d ON d.id = a.department_id
       LEFT JOIN users u ON u.id = a.reviewed_by
      WHERE a.report_id = ? ORDER BY a.created_at DESC LIMIT 1`,
  )
    .bind(reportId)
    .first<any>();
  if (!row) return null;
  const groups = await env.DB.prepare(
    `SELECT g.id, g.mode, g.confidence, g.status, g.created_at, g.note,
            (SELECT COUNT(*) FROM duplicate_group_members m WHERE m.group_id = g.id) AS member_count
       FROM duplicate_groups g
      WHERE g.canonical_report_id = ? OR g.id IN (SELECT group_id FROM duplicate_group_members WHERE report_id = ?)
      ORDER BY g.created_at DESC`,
  )
    .bind(reportId, reportId)
    .all<any>();
  const members = await env.DB.prepare(
    `SELECT m.group_id, m.report_id, m.similarity, r.ticket_no, r.title
       FROM duplicate_group_members m JOIN reports r ON r.id = m.report_id
      WHERE m.group_id IN (SELECT id FROM duplicate_groups WHERE canonical_report_id = ? OR id IN
        (SELECT group_id FROM duplicate_group_members WHERE report_id = ?))`,
  )
    .bind(reportId, reportId)
    .all<any>();

  return {
    id: row.id,
    priorityScore: row.priority_score,
    priorityLabel: row.priority_label,
    factors: safeParse(row.factors, []),
    departmentId: row.department_id,
    departmentName: row.department_name,
    departmentConfidence: row.department_confidence,
    summary: row.summary,
    duplicateCandidates: safeParse(row.duplicate_candidates, []),
    transcript: row.transcript,
    analysisNote: row.analysis_note,
    reviewState: row.review_state,
    reviewedBy: row.reviewer_name,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    duplicateGroups: groups.results.map((g: any) => ({
      id: g.id,
      mode: g.mode,
      confidence: g.confidence,
      status: g.status,
      note: g.note,
      createdAt: g.created_at,
      memberCount: g.member_count,
      members: members.results
        .filter((m: any) => m.group_id === g.id)
        .map((m: any) => ({
          reportId: m.report_id,
          ticketNo: m.ticket_no,
          title: m.title,
          similarity: m.similarity,
        })),
    })),
  };
}

export function safeParse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function addStatus(
  env: Env,
  reportId: string,
  from: string | null,
  to: string,
  note: string | null,
  actor: SessionUser | null,
) {
  await env.DB.prepare(
    `INSERT INTO report_status_history (id, report_id, from_status, to_status, note, actor_id, actor_role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(`sth_${crypto.randomUUID()}`, reportId, from, to, note, actor?.id ?? null, actor?.role ?? null, nowIso())
    .run();
}

export function roleLabel(role: Role) {
  return role === "super_admin" ? "Super Admin" : role === "admin" ? "City Admin" : role === "officer" ? "Department Officer" : "Citizen";
}
