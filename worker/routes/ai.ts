import { Hono } from "hono";
import type { AppEnv } from "../env";
import { AUTHORITY, currentUser } from "../auth";
import { HttpError, audit, clientIp, nowIso, nid, notify, rateLimit, readJson } from "../lib";
import { REPORT_SELECT, loadReport, mapReport } from "./shared";
import { aiReviewSchema, formatZodError, mergeSchema } from "../schemas";
import { runAnalysis, mergeIntoCanonical } from "./reports";
import { suggestCategory } from "../ai";
import { resolveAiProvider } from "../ai-provider";

const ai = new Hono<AppEnv>();

ai.get("/capabilities", async (c) => {
  const { status } = resolveAiProvider(c.env);
  return c.json({
    provider: status,
    live: [
      {
        key: "priority",
        label: "AI-based priority estimation",
        status: "live",
        method: "Transparent weighted scoring of severity, category impact, upvotes, nearby report frequency and location centrality.",
      },
      {
        key: "department",
        label: "Department recommendation",
        status: "live",
        method: "Category-to-department routing with a confidence score; authorities may override on assignment.",
      },
      {
        key: "duplicates",
        label: "Duplicate detection and merging",
        status: "live",
        method: "Trigram text similarity + haversine distance + category match. Auto-merges only above 0.86 similarity within 60 m, flags 0.55+ for review, and every merge is reversible.",
      },
      {
        key: "summary",
        label: "Report summarisation",
        status: "live",
        method: "Extractive summary built from the report text and structured fields (no invented facts).",
      },
      {
        key: "category_hint",
        label: "Keyword category suggestion",
        status: "live",
        method: "Keyword matching over the description for an editable suggestion.",
      },
    ],
    unavailable: [
      {
        key: "image_detection",
        label: "Image-based civic issue detection",
        status: "not_configured",
        reason:
          "Requires a vision model endpoint and API key that are not provisioned for this deployment. Photos are stored and shown, but no visual conclusion is generated.",
      },
      {
        key: "speech_to_text",
        label: "Voice-to-text transcription",
        status: "not_configured",
        reason:
          "Audio is stored and playable, but transcription needs a speech model endpoint. The transcript field stays empty rather than being filled with a guess.",
      },
      {
        key: "multilingual_nlp",
        label: "Multilingual free-text understanding",
        status: "partial",
        reason:
          "The interface is translated into 6 languages. The NLP scoring works on Latin script; Indic-script free text is stored and read by officers without machine translation.",
      },
      {
        key: "before_after",
        label: "Before/after resolution evidence analysis",
        status: "not_configured",
        reason:
          "Resolution evidence is stored and shown side by side with the original report, but automated visual comparison requires a vision model and is not claimed.",
      },
    ],
    safeguards: [
      "Every AI-assisted decision is labelled and reviewable by an authority.",
      "Only high-confidence duplicates are merged automatically; all merges are reversible.",
      "Uncertain duplicates are flagged for officer review instead of being merged.",
      "AI priority never marks a report as resolved — only a human authority does.",
    ],
  });
});

ai.post("/category-hint", async (c) => {
  const user = currentUser(c);
  if (!(await rateLimit(c.env, `category-hint:${user.id}`, 60, 3600))) {
    throw new HttpError(429, "Too many category suggestions. Please try again later.");
  }
  const body = await readJson<{ text?: string }>(c.req.raw);
  const text = (body.text ?? "").slice(0, 2000);
  if (text.trim().length < 5) throw new HttpError(400, "Add a longer description first.");
  return c.json(suggestCategory(text));
});

ai.post("/reports/:id/analyze", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (!(AUTHORITY.includes(user.role) || user.id === report.reporter_id)) {
    throw new HttpError(403, "You cannot re-run analysis for this report.");
  }
  const votes = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM votes WHERE report_id = ?`)
    .bind(report.id)
    .first<{ n: number }>();
  const result = await runAnalysis(
    c.env,
    {
      id: report.id,
      title: report.title,
      description: report.description,
      category: report.category,
      severity: report.severity,
      lat: report.lat,
      lng: report.lng,
      city_id: report.city_id,
      address: report.address,
    },
    { votes: Number(votes?.n ?? 0), reporterId: report.reporter_id },
  );
  await audit(c.env, user, "ai.analyze", "report", report.id, { score: result.priority.score }, clientIp(c.req.raw));
  return c.json({
    priority: result.priority,
    department: result.department,
    duplicates: result.candidates,
    summary: result.summary,
    note: result.analysisNote,
  });
});

ai.patch("/reports/:id/review", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can review AI output.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) throw new HttpError(403, "Report is outside your city.");
  const parsed = aiReviewSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));

  const analysis = await c.env.DB.prepare(
    `SELECT id FROM ai_analysis WHERE report_id = ? ORDER BY created_at DESC LIMIT 1`,
  )
    .bind(report.id)
    .first<{ id: string }>();
  if (!analysis) throw new HttpError(404, "No analysis exists for this report.");

  await c.env.DB.prepare(
    `UPDATE ai_analysis SET review_state = ?, reviewed_by = ?, reviewed_at = ?, analysis_note = COALESCE(?, analysis_note) WHERE id = ?`,
  )
    .bind(parsed.data.state, user.id, nowIso(), parsed.data.note || null, analysis.id)
    .run();
  await audit(c.env, user, "ai.review", "report", report.id, parsed.data, clientIp(c.req.raw));
  return c.json({ ok: true, reviewState: parsed.data.state });
});

ai.post("/merge", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can merge reports.");
  const parsed = mergeSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { canonicalReportId, memberReportIds, note } = parsed.data;

  const canonical = await loadReport(c.env, canonicalReportId, user);
  if (user.role !== "super_admin" && user.cityId && canonical.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  if (canonical.merged_into_id) throw new HttpError(400, "The selected canonical report is itself merged into another report.");
  const ids = [...new Set(memberReportIds)].filter((id) => id !== canonicalReportId);
  if (!ids.length) throw new HttpError(400, "Select at least one report to merge.");

  const merged: string[] = [];
  for (const id of ids) {
    const member = await loadReport(c.env, id, user);
    if (member.city_id !== canonical.city_id) throw new HttpError(400, "Reports must be in the same city.");
    if (member.merged_into_id) continue;
    await mergeIntoCanonical(c.env, canonical.id, member.id, 1, "manual", user);
    merged.push(member.ticket_no);
    await notify(
      c.env,
      member.reporter_id,
      "Report merged",
      `${member.ticket_no} was merged into ${canonical.ticket_no} by an authority. An administrator can reverse this.`,
      "duplicate",
      canonical.id,
    );
  }
  await c.env.DB.prepare(
    `UPDATE duplicate_groups SET note = COALESCE(?, note) WHERE canonical_report_id = ? AND status = 'active'`,
  )
    .bind(note || null, canonical.id)
    .run();
  await audit(c.env, user, "ai.merge.manual", "report", canonical.id, { merged }, clientIp(c.req.raw));
  return c.json({ ok: true, merged });
});

ai.post("/merge/:groupId/reverse", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can reverse merges.");
  const group = await c.env.DB.prepare(
    `SELECT g.*, r.city_id, r.ticket_no FROM duplicate_groups g JOIN reports r ON r.id = g.canonical_report_id WHERE g.id = ?`,
  )
    .bind(c.req.param("groupId"))
    .first<any>();
  if (!group) throw new HttpError(404, "Duplicate group not found.");
  if (group.status === "reversed") throw new HttpError(400, "This merge has already been reversed.");
  if (user.role === "admin" && group.city_id !== user.cityId) throw new HttpError(403, "Group is outside your city.");

  const members = await c.env.DB.prepare(
    `SELECT m.report_id, r.ticket_no, r.reporter_id FROM duplicate_group_members m JOIN reports r ON r.id = m.report_id WHERE m.group_id = ?`,
  )
    .bind(group.id)
    .all<any>();

  await c.env.DB.prepare(`UPDATE duplicate_groups SET status = 'reversed', reversed_by = ?, reversed_at = ? WHERE id = ?`)
    .bind(user.id, nowIso(), group.id)
    .run();
  for (const m of members.results) {
    await c.env.DB.prepare(`UPDATE reports SET merged_into_id = NULL, updated_at = ? WHERE id = ? AND merged_into_id = ?`)
      .bind(nowIso(), m.report_id, group.canonical_report_id)
      .run();
    await c.env.DB.prepare(
      `UPDATE reports SET duplicate_count = MAX(0, duplicate_count - 1) WHERE id = ?`,
    )
      .bind(group.canonical_report_id)
      .run();
    await notify(
      c.env,
      m.reporter_id,
      "Merge reversed",
      `${m.ticket_no} is active again; the earlier duplicate merge was reversed by an authority.`,
      "duplicate",
      m.report_id,
    );
  }
  await audit(c.env, user, "ai.merge.reverse", "report", group.canonical_report_id, askDetail(group), clientIp(c.req.raw));
  return c.json({ ok: true, released: members.results.length });
});

function askDetail(group: any) {
  return { groupId: group.id, canonical: group.ticket_no, mode: group.mode };
}

export default ai;
