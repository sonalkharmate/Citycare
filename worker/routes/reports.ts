import { Hono } from "hono";
import type { AppEnv, SessionUser } from "../env";
import { CATEGORIES } from "../env";
import { currentUser } from "../auth";
import { HttpError, audit, bbox, clientIp, haversine, nowIso, nid, notify, rateLimit, readJson } from "../lib";
import { commentSchema, formatZodError, reportSchema } from "../schemas";
import {
  REPORT_SELECT,
  addStatus,
  assertCanView,
  isAuthority,
  loadAi,
  loadComments,
  loadEvidence,
  loadHistory,
  loadMedia,
  loadReport,
  mapReport,
} from "./shared";
import {
  AUTO_MERGE_MAX_METRES,
  AUTO_MERGE_THRESHOLD,
  REVIEW_THRESHOLD,
  estimatePriority,
  recommendDepartment,
  scoreDuplicate,
  summarizeReport,
} from "../ai";

const reports = new Hono<AppEnv>();

const BLOCKED_WORDS = ["idiot", "stupid", "moron", "bastard", "scamster", "chutiya", "madarchod", "bhenchod"];

export function moderateText(body: string): string | null {
  const lower = body.toLowerCase();
  for (const word of BLOCKED_WORDS) {
    if (new RegExp(`\\b${word}`, "i").test(lower)) return "Comment contains abusive language.";
  }
  if ((body.match(/https?:\/\//g) ?? []).length > 1) return "Comments may contain at most one link.";
  if (/(.)\1{12,}/.test(body)) return "Comment looks like spam (repeated characters).";
  return null;
}

/** Creates the reviewable AI analysis row and returns its payload. */
export async function runAnalysis(
  env: AppEnv["Bindings"],
  report: {
    id: string;
    title: string;
    description: string;
    category: string;
    severity: any;
    lat: number;
    lng: number;
    city_id: string;
    address: string | null;
  },
  options: { votes?: number; reporterId: string } = { reporterId: "" },
) {
  const city = await env.DB.prepare(`SELECT center_lat, center_lng FROM cities WHERE id = ?`)
    .bind(report.city_id)
    .first<{ center_lat: number; center_lng: number }>();
  const box = bbox(report.lat, report.lng, 300);
  const nearby = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports
      WHERE category = ? AND id != ? AND merged_into_id IS NULL
        AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?
        AND created_at >= datetime('now', '-30 day')`,
  )
    .bind(report.category, report.id, box.minLat, box.maxLat, box.minLng, box.maxLng)
    .first<{ n: number }>();

  const departments = await env.DB.prepare(
    `SELECT id, name, category FROM departments WHERE city_id = ? AND is_active = 1`,
  )
    .bind(report.city_id)
    .all<{ id: string; name: string; category: string }>();

  const priority = estimatePriority({
    title: report.title,
    description: report.description,
    category: report.category,
    severity: report.severity,
    lat: report.lat,
    lng: report.lng,
    cityCenter: { lat: city?.center_lat ?? report.lat, lng: city?.center_lng ?? report.lng },
    votes: options.votes ?? 0,
    nearbyReports30d: Number(nearby?.n ?? 0),
  });
  const dept = recommendDepartment(report.category, departments.results);

  const near = await env.DB.prepare(
    `SELECT id, title, description, category, lat, lng FROM reports
      WHERE city_id = ? AND id != ? AND merged_into_id IS NULL
        AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?
      ORDER BY created_at DESC LIMIT 25`,
  )
    .bind(report.city_id, report.id, box.minLat, box.maxLat, box.minLng, box.maxLng)
    .all<any>();

  const candidates = near.results
    .map((c) =>
      scoreDuplicate(
        { title: report.title, description: report.description, category: report.category, lat: report.lat, lng: report.lng },
        { id: c.id, title: c.title, description: c.description, category: c.category, lat: c.lat, lng: c.lng },
      ),
    )
    .filter((c) => c.score >= REVIEW_THRESHOLD)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const summary = summarizeReport({
    title: report.title,
    description: report.description,
    category: report.category,
    severity: report.severity,
    address: report.address,
    votes: options.votes ?? 0,
  });

  const analysisNote =
    "Rule-based assist: priority scoring, department routing, text-similarity duplicate matching. Image recognition and speech-to-text are not configured on this deployment, so no visual or audio conclusion is claimed.";

  const id = nid("ai");
  await env.DB.prepare(
    `INSERT INTO ai_analysis (id, report_id, priority_score, priority_label, factors, department_id,
      department_confidence, summary, duplicate_candidates, transcript, analysis_note, review_state, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'pending', ?)`,
  )
    .bind(
      id,
      report.id,
      priority.score,
      priority.label,
      JSON.stringify(priority.factors),
      dept.departmentId,
      dept.confidence,
      summary,
      JSON.stringify(candidates),
      analysisNote,
      nowIso(),
    )
    .run();

  await env.DB.prepare(
    `UPDATE reports SET priority_score = ?, priority_label = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(priority.score, priority.label, nowIso(), report.id)
    .run();

  return { id, priority, department: dept, candidates, summary, analysisNote };
}

async function mergeIntoCanonical(env: AppEnv["Bindings"], canonicalId: string, memberId: string, confidence: number, mode: "auto" | "manual", actor: SessionUser | null) {
  const groupId = nid("dup");
  const existingGroup = await env.DB.prepare(
    `SELECT id FROM duplicate_groups WHERE canonical_report_id = ? AND status = 'active'`,
  )
    .bind(canonicalId)
    .first<{ id: string }>();

  const group = existingGroup?.id ?? groupId;
  if (!existingGroup) {
    await env.DB.prepare(
      `INSERT INTO duplicate_groups (id, canonical_report_id, mode, confidence, status, note, created_by, created_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
    )
      .bind(group, canonicalId, mode, confidence, mode === "auto" ? "Automatic high-confidence duplicate merge" : "Manual merge by authority", actor?.id ?? null, nowIso())
      .run();
  }
  await env.DB.prepare(
    `INSERT INTO duplicate_group_members (id, group_id, report_id, similarity) VALUES (?, ?, ?, ?)`,
  )
    .bind(nid("dgm"), group, memberId, confidence)
    .run();
  await env.DB.prepare(
    `UPDATE reports SET merged_into_id = ?, updated_at = ? WHERE id = ? AND merged_into_id IS NULL`,
  )
    .bind(canonicalId, nowIso(), memberId)
    .run();
  await env.DB.prepare(`UPDATE reports SET duplicate_count = duplicate_count + 1 WHERE id = ?`)
    .bind(canonicalId)
    .run();
  return group;
}

reports.post("/", async (c) => {
  const user = currentUser(c);
  const ip = clientIp(c.req.raw);
  if (!(await rateLimit(c.env, `report:${user.id}`, 10, 3600))) {
    throw new HttpError(429, "You have submitted several reports in the last hour. Please try again later.");
  }
  if (!(await rateLimit(c.env, `report-ip:${ip}`, 20, 3600))) {
    throw new HttpError(429, "Too many reports from this network. Please try again later.");
  }
  const parsed = reportSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;

  // Resolve the city from the reported coordinates (nearest active city centre),
  // not from the reporter's account: a citizen may report an issue in another city.
  const cities = await c.env.DB.prepare(`SELECT id, name, center_lat, center_lng FROM cities WHERE is_active = 1`).all<any>();
  if (!cities.results.length) throw new HttpError(500, "No cities configured.");
  let matched: any = cities.results[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of cities.results) {
    const distance = haversine(body.lat, body.lng, candidate.center_lat, candidate.center_lng);
    if (distance < bestDistance) {
      bestDistance = distance;
      matched = candidate;
    }
  }

  const { nextReportTicket } = await import("../lib");
  const ticketNo = await nextReportTicket(c.env);
  const id = nid("rep");
  const now = nowIso();

  await c.env.DB.prepare(
    `INSERT INTO reports (id, ticket_no, title, description, category, severity, status, priority_label,
      priority_score, city_id, department_id, reporter_id, address, lat, lng, is_public, is_suspicious,
      merged_into_id, duplicate_count, reopened_count, resolved_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'submitted', 'medium', 0, ?, NULL, ?, ?, ?, ?, ?, 0, NULL, 0, 0, NULL, ?, ?)`,
  )
    .bind(
      id,
      ticketNo,
      body.title,
      body.description,
      body.category,
      body.severity,
      matched.id,
      user.id,
      body.address || null,
      body.lat,
      body.lng,
      body.isPublic ? 1 : 0,
      now,
      now,
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO locations (id, report_id, lat, lng, accuracy, source, address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(nid("loc"), id, body.lat, body.lng, body.accuracy ?? null, body.locationSource, body.address || null, now)
    .run();

  await addStatus(c.env, id, null, "submitted", "Report received by CityCare.", user);

  const analysis = await runAnalysis(c.env, {
    id,
    title: body.title,
    description: body.description,
    category: body.category,
    severity: body.severity,
    lat: body.lat,
    lng: body.lng,
    city_id: matched.id,
    address: body.address || null,
  }, { votes: 0, reporterId: user.id });

  let mergedInto: string | null = null;
  const best = analysis.candidates[0];
  if (best && best.score >= AUTO_MERGE_THRESHOLD && best.distanceMetres <= AUTO_MERGE_MAX_METRES) {
    await mergeIntoCanonical(c.env, best.reportId, id, best.score, "auto", null);
    mergedInto = best.reportId;
    await notify(
      c.env,
      user.id,
      "Report linked to an existing issue",
      `Your report ${ticketNo} was merged into ${best.title} (${best.distanceMetres} m away, ${Math.round(best.score * 100)}% text/location similarity). Authorities can reverse this merge.`,
      "duplicate",
      best.reportId,
    );
  } else {
    await notify(c.env, user.id, "Report received", `Your report ${ticketNo} is now in the queue for review.`, "report", id);
  }

  await audit(c.env, user, "report.create", "report", id, { ticketNo, category: body.category, mergedInto }, ip);

  const row = await loadReport(c.env, id, user);
  const created = mapReport(row, user);

  if (!mergedInto) {
    const admins = await c.env.DB.prepare(
      `SELECT id FROM users WHERE role IN ('admin','officer') AND is_active = 1 AND (city_id = ? OR role = 'super_admin')`,
    )
      .bind(matched.id)
      .all<{ id: string }>();
    for (const a of admins.results.slice(0, 40)) {
      await notify(c.env, a.id, "New civic report", `${ticketNo} · ${titleCase(body.category)} — ${body.title}`, "queue", id);
    }
  }

  return c.json(
    {
      report: created,
      analysis: {
        priority: analysis.priority,
        department: { id: analysis.department.departmentId, confidence: analysis.department.confidence, reason: analysis.department.reason },
        duplicates: analysis.candidates,
        summary: analysis.summary,
        autoMergedInto: mergedInto,
        note: analysis.analysisNote,
      },
    },
    201,
  );
});

function titleCase(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

reports.get("/mine", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const status = url.searchParams.get("status");
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE r.reporter_id = ? ${status ? "AND r.status = ?" : ""} ORDER BY r.created_at DESC`,
  )
    .bind(...(status ? [user.id, status] : [user.id]))
    .all<any>();
  return c.json({ reports: rows.results.map((r) => mapReport(r, user)) });
});

reports.get("/:id", async (c) => {
  const user = c.get("user");
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const [media, history, comments, evidence, ai] = await Promise.all([
    loadMedia(c.env, row.id),
    loadHistory(c.env, row.id),
    loadComments(c.env, row.id, user),
    loadEvidence(c.env, row.id),
    loadAi(c.env, row.id),
  ]);
  const assignment = await c.env.DB.prepare(
    `SELECT a.id, a.note, a.created_at, d.name AS department_name, u.full_name AS officer_name
       FROM assignments a LEFT JOIN departments d ON d.id = a.department_id LEFT JOIN users u ON u.id = a.officer_id
      WHERE a.report_id = ? ORDER BY a.created_at DESC`,
  )
    .bind(row.id)
    .all<any>();

  const feedback = await c.env.DB.prepare(
    `SELECT rating, comment, created_at FROM feedback WHERE report_id = ? LIMIT 1`,
  )
    .bind(row.id)
    .first<any>();

  return c.json({
    report: mapReport(row, user),
    media,
    history,
    comments,
    evidence,
    ai,
    assignments: assignment.results.map((a: any) => ({
      id: a.id,
      note: a.note,
      createdAt: a.created_at,
      departmentName: a.department_name,
      officerName: a.officer_name,
    })),
    feedback: feedback ? { rating: feedback.rating, comment: feedback.comment } : null,
    permissions: {
      canModerate: isAuthority(user),
      canReopen: Boolean(user && user.id === row.reporter_id && ["resolved", "in_progress"].includes(row.status)),
    },
  });
});

reports.post("/:id/reopen", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  if (row.reporter_id !== user.id) throw new HttpError(403, "Only the reporter can reopen this issue.");
  if (!["resolved", "in_progress"].includes(row.status)) {
    throw new HttpError(400, "Only resolved or in-progress reports can be reopened.");
  }
  await c.env.DB.prepare(
    `UPDATE reports SET status = 'reopened', reopened_count = reopened_count + 1, resolved_at = NULL, updated_at = ? WHERE id = ?`,
  )
    .bind(nowIso(), row.id)
    .run();
  await addStatus(c.env, row.id, row.status, "reopened", "Citizen reported that the issue is not resolved.", user);
  const officers = await c.env.DB.prepare(
    `SELECT officer_id FROM assignments WHERE report_id = ? AND is_active = 1 AND officer_id IS NOT NULL`,
  )
    .bind(row.id)
    .all<{ officer_id: string }>();
  for (const o of officers.results) {
    await notify(c.env, o.officer_id, "Issue reopened", `${row.ticket_no} was reopened by the citizen.`, "reopen", row.id);
  }
  const admins = await c.env.DB.prepare(
    `SELECT id FROM users WHERE role IN ('admin','super_admin') AND is_active = 1 AND (city_id = ? OR role = 'super_admin')`,
  )
    .bind(row.city_id)
    .all<{ id: string }>();
  for (const a of admins.results) {
    await notify(c.env, a.id, "Issue reopened", `${row.ticket_no} was reopened by the citizen.`, "reopen", row.id);
  }
  await audit(c.env, user, "report.reopen", "report", row.id, { previous: row.status }, clientIp(c.req.raw));
  return c.json({ ok: true, status: "reopened" });
});

reports.post("/:id/vote", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const existing = await c.env.DB.prepare(`SELECT id FROM votes WHERE report_id = ? AND user_id = ?`)
    .bind(row.id, user.id)
    .first<{ id: string }>();
  if (existing) {
    await c.env.DB.prepare(`DELETE FROM votes WHERE id = ?`).bind(existing.id).run();
    return c.json({ voted: false });
  }
  await c.env.DB.prepare(`INSERT INTO votes (id, report_id, user_id, created_at) VALUES (?, ?, ?, ?)`)
    .bind(nid("vot"), row.id, user.id, nowIso())
    .run();
  const count = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM votes WHERE report_id = ?`)
    .bind(row.id)
    .first<{ n: number }>();
  return c.json({ voted: true, voteCount: Number(count?.n ?? 0) });
});

reports.post("/:id/comments", async (c) => {
  const user = currentUser(c);
  const ip = clientIp(c.req.raw);
  if (!(await rateLimit(c.env, `comment:${user.id}`, 6, 600))) {
    throw new HttpError(429, "You are commenting too quickly. Please wait a few minutes.");
  }
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const parsed = commentSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const reason = moderateText(parsed.data.body);
  if (reason) throw new HttpError(400, reason);

  const isOfficial = isAuthority(user);
  await c.env.DB.prepare(
    `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(nid("cmt"), row.id, user.id, parsed.data.body, isOfficial ? 1 : 0, nowIso())
    .run();

  if (row.reporter_id !== user.id) {
    await notify(
      c.env,
      row.reporter_id,
      isOfficial ? "Official update on your report" : "New comment on your report",
      `${user.fullName}: ${parsed.data.body.slice(0, 120)}`,
      "comment",
      row.id,
    );
  }
  await audit(c.env, user, "report.comment", "report", row.id, { ip }, ip);
  return c.json({ ok: true });
});

reports.post("/:id/feedback", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  if (row.reporter_id !== user.id) throw new HttpError(403, "Only the reporter can leave feedback.");
  if (row.status !== "resolved") throw new HttpError(400, "Feedback is available after the issue is resolved.");
  const body = await readJson<{ rating?: number; comment?: string }>(c.req.raw);
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, "Rating must be 1-5.");
  await c.env.DB.prepare(
    `INSERT INTO feedback (id, report_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(report_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`,
  )
    .bind(nid("fbk"), row.id, user.id, rating, (body.comment ?? "").slice(0, 500), nowIso())
    .run();
  await audit(c.env, user, "report.feedback", "report", row.id, { rating }, clientIp(c.req.raw));
  return c.json({ ok: true });
});

export { mergeIntoCanonical, titleCase };
export default reports;
