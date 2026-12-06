import { Hono } from "hono";
import type { AppEnv, SessionUser } from "../env";
import { AUTHORITY, currentUser, requireRole } from "../auth";
import { HttpError, audit, clientIp, nowIso, nid, notify, readJson } from "../lib";
import { REPORT_SELECT, addStatus, loadReport, mapReport } from "./shared";
import { assignSchema, formatZodError, statusSchema, suspiciousSchema } from "../schemas";

const authority = new Hono<AppEnv>();
authority.use("*", requireRole(...AUTHORITY));

function cityFilter(user: SessionUser): { clause: string; binds: unknown[] } {
  if (user.role === "super_admin") return { clause: "", binds: [] };
  if (user.cityId) return { clause: " AND r.city_id = ?", binds: [user.cityId] };
  return { clause: " AND 1 = 0", binds: [] };
}

authority.get("/summary", async (c) => {
  const user = currentUser(c);
  const scope = cityFilter(user);

  const counts = await c.env.DB.prepare(
    `SELECT status, COUNT(*) AS n FROM reports r WHERE merged_into_id IS NULL ${scope.clause} GROUP BY status`,
  )
    .bind(...scope.binds)
    .all<{ status: string; n: number }>();

  const assignedToMe = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports r JOIN assignments a ON a.report_id = r.id AND a.is_active = 1
      WHERE a.officer_id = ? AND r.status != 'resolved' AND r.merged_into_id IS NULL`,
  )
    .bind(user.id)
    .first<{ n: number }>();

  const priorityCounts = await c.env.DB.prepare(
    `SELECT priority_label AS label, COUNT(*) AS n FROM reports r
      WHERE merged_into_id IS NULL AND status != 'resolved' ${scope.clause} GROUP BY priority_label`,
  )
    .bind(...scope.binds)
    .all<{ label: string; n: number }>();

  const avg = await c.env.DB.prepare(
    `SELECT AVG(julianday(resolved_at) - julianday(created_at)) AS days FROM reports r
      WHERE status = 'resolved' AND resolved_at IS NOT NULL ${scope.clause}`,
  )
    .bind(...scope.binds)
    .first<{ days: number | null }>();

  const suspicious = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports r WHERE is_suspicious = 1 ${scope.clause}`,
  )
    .bind(...scope.binds)
    .first<{ n: number }>();

  const duplicates = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM duplicate_groups WHERE status = 'active'`,
  ).first<{ n: number }>();

  const departmentLoad = await c.env.DB.prepare(
    `SELECT d.id, d.name, COUNT(r.id) AS open_reports
       FROM departments d LEFT JOIN reports r ON r.department_id = d.id AND r.status != 'resolved' AND r.merged_into_id IS NULL
      WHERE d.is_active = 1 ${user.role === "super_admin" ? "" : "AND d.city_id = ?"}
      GROUP BY d.id ORDER BY open_reports DESC`,
  )
    .bind(...(user.role === "super_admin" ? [] : [user.cityId ?? ""]))
    .all<any>();

  return c.json({
    statusCounts: Object.fromEntries(counts.results.map((r) => [r.status, Number(r.n)])),
    priorityCounts: Object.fromEntries(priorityCounts.results.map((r) => [r.label, Number(r.n)])),
    assignedToMe: Number(assignedToMe?.n ?? 0),
    avgResolutionDays: avg?.days ? Math.round(avg.days * 10) / 10 : null,
    suspicious: Number(suspicious?.n ?? 0),
    activeDuplicateGroups: Number(duplicates?.n ?? 0),
    departmentLoad: departmentLoad.results.map((d) => ({
      id: d.id,
      name: d.name,
      openReports: Number(d.open_reports),
    })),
  });
});

authority.get("/reports", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const scope = cityFilter(user);
  const filters = [url.searchParams.get("includeMerged") === "1" ? "1 = 1" : "r.merged_into_id IS NULL"];
  const binds: unknown[] = [];

  if (user.role === "officer") {
    if (url.searchParams.get("scope") === "mine") {
      filters.push(
        `(r.department_id = ? OR r.id IN (SELECT report_id FROM assignments WHERE officer_id = ? AND is_active = 1))`,
      );
      binds.push(user.departmentId ?? "", user.id);
    } else {
      filters.push("r.department_id = ?");
      binds.push(user.departmentId ?? "");
    }
  }
  for (const [param, column] of [
    ["status", "r.status"],
    ["category", "r.category"],
    ["priority", "r.priority_label"],
    ["departmentId", "r.department_id"],
  ] as const) {
    const value = url.searchParams.get(param);
    if (value) {
      filters.push(`${column} = ?`);
      binds.push(value);
    }
  }
  if (url.searchParams.get("suspicious") === "1") filters.push("r.is_suspicious = 1");
  const q = url.searchParams.get("q");
  if (q) {
    filters.push("(r.title LIKE ? OR r.ticket_no LIKE ? OR r.address LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE ${filters.join(" AND ")} ${scope.clause} ORDER BY r.priority_score DESC, r.created_at DESC LIMIT 200`,
  )
    .bind(...binds, ...scope.binds)
    .all<any>();

  return c.json({ reports: rows.results.map((r) => mapReport(r, user)) });
});

authority.get("/officers", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.department_id, d.name AS department_name
       FROM users u LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.role = 'officer' AND u.is_active = 1 ${user.role === "super_admin" ? "" : "AND u.city_id = ?"}
      ORDER BY u.full_name`,
  )
    .bind(...(user.role === "super_admin" ? [] : [user.cityId ?? ""]))
    .all<any>();
  return c.json({
    officers: rows.results.map((o) => ({
      id: o.id,
      fullName: o.full_name,
      email: o.email,
      departmentId: o.department_id,
      departmentName: o.department_name,
    })),
  });
});

authority.patch("/reports/:id/status", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role !== "super_admin" && user.cityId && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  if (user.role === "officer") {
    const allowed = await c.env.DB.prepare(
      `SELECT 1 AS ok FROM assignments WHERE report_id = ? AND is_active = 1 AND (officer_id = ? OR department_id = ?)`,
    )
      .bind(report.id, user.id, user.departmentId ?? "")
      .first();
    const sameDept = report.department_id && report.department_id === user.departmentId;
    if (!allowed && !sameDept) throw new HttpError(403, "This report is not assigned to you.");
  }
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }

  const parsed = statusSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { status, note } = parsed.data;
  if (status === report.status) throw new HttpError(400, `Report is already ${status.replace("_", " ")}.`);

  const resolvedAt = status === "resolved" ? nowIso() : null;
  await c.env.DB.prepare(`UPDATE reports SET status = ?, resolved_at = ?, updated_at = ? WHERE id = ?`)
    .bind(status, resolvedAt, nowIso(), report.id)
    .run();
  await addStatus(c.env, report.id, report.status, status, note || null, user);

  const label = status.replace("_", " ");
  await notify(
    c.env,
    report.reporter_id,
    `Report ${label}`,
    `${report.ticket_no} is now ${label}.${note ? ` Official note: ${note}` : ""}`,
    "status",
    report.id,
  );
  await audit(c.env, user, "report.status", "report", report.id, { from: report.status, to: status, note }, clientIp(c.req.raw));
  return c.json({ ok: true, status });
});

authority.patch("/reports/:id/assign", async (c) => {
  const user = currentUser(c);
  if (!["admin", "super_admin"].includes(user.role)) throw new HttpError(403, "Only administrators can assign reports.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) throw new HttpError(403, "This report is outside your city.");

  const parsed = assignSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { departmentId, officerId, note } = parsed.data;

  const dept = await c.env.DB.prepare(`SELECT id, name, city_id FROM departments WHERE id = ? AND is_active = 1`)
    .bind(departmentId)
    .first<any>();
  if (!dept) throw new HttpError(404, "Department not found.");
  if (dept.city_id !== report.city_id) throw new HttpError(400, "Department belongs to a different city.");

  let officerName: string | null = null;
  if (officerId) {
    const officer = await c.env.DB.prepare(
      `SELECT id, full_name FROM users WHERE id = ? AND role = 'officer' AND is_active = 1`,
    )
      .bind(officerId)
      .first<any>();
    if (!officer) throw new HttpError(404, "Officer not found.");
    officerName = officer.full_name;
  }

  await c.env.DB.prepare(`UPDATE assignments SET is_active = 0, closed_at = ? WHERE report_id = ? AND is_active = 1`)
    .bind(nowIso(), report.id)
    .run();
  await c.env.DB.prepare(
    `INSERT INTO assignments (id, report_id, department_id, officer_id, assigned_by, note, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
  )
    .bind(nid("asg"), report.id, departmentId, officerId ?? null, user.id, note || null, nowIso())
    .run();

  const nextStatus = ["submitted", "under_review", "reopened"].includes(report.status) ? "assigned" : report.status;
  await c.env.DB.prepare(`UPDATE reports SET department_id = ?, status = ?, updated_at = ? WHERE id = ?`)
    .bind(departmentId, nextStatus, nowIso(), report.id)
    .run();
  await addStatus(
    c.env,
    report.id,
    report.status,
    nextStatus,
    note || `Assigned to ${dept.name}${officerName ? ` (${officerName})` : ""}.`,
    user,
  );

  if (officerId) {
    await notify(
      c.env,
      officerId,
      "New report assigned",
      `${report.ticket_no} · ${report.title} — priority ${report.priority_label}.`,
      "assignment",
      report.id,
    );
  }
  await notify(
    c.env,
    report.reporter_id,
    "Report assigned",
    `${report.ticket_no} has been assigned to ${dept.name}${officerName ? ` (${officerName})` : ""}.`,
    "assignment",
    report.id,
  );
  await audit(c.env, user, "report.assign", "report", report.id, { departmentId, officerId, note }, clientIp(c.req.raw));
  return c.json({ ok: true, status: nextStatus });
});

authority.patch("/reports/:id/suspicious", async (c) => {
  const user = currentUser(c);
  if (!["admin", "super_admin"].includes(user.role)) throw new HttpError(403, "Only administrators can review reports.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  const parsed = suspiciousSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  await c.env.DB.prepare(`UPDATE reports SET is_suspicious = ?, suspicious_reason = ?, updated_at = ? WHERE id = ?`)
    .bind(parsed.data.isSuspicious ? 1 : 0, parsed.data.reason || null, nowIso(), report.id)
    .run();
  if (parsed.data.isSuspicious) {
    await notify(
      c.env,
      report.reporter_id,
      "Report flagged for review",
      `${report.ticket_no} was flagged by an administrator: ${parsed.data.reason || "pending verification"}.`,
      "moderation",
      report.id,
    );
  }
  await audit(c.env, user, "report.suspicious", "report", report.id, parsed.data, clientIp(c.req.raw));
  return c.json({ ok: true });
});

export default authority;
