import { Hono } from "hono";
import type { AppEnv } from "../env";
import { REPORT_SELECT, mapReport } from "./shared";
import { parsePaging } from "../lib";
import type { SessionUser } from "../env";

const pub = new Hono<AppEnv>();

async function votedIds(env: AppEnv["Bindings"], viewer: SessionUser | null, ids: string[]) {
  const voted = new Set<string>();
  if (!viewer || !ids.length) return voted;
  const placeholders = ids.map(() => "?").join(",");
  const { results } = await env.DB.prepare(
    `SELECT report_id FROM votes WHERE user_id = ? AND report_id IN (${placeholders})`,
  )
    .bind(viewer.id, ...ids)
    .all<{ report_id: string }>();
  for (const row of results) voted.add(row.report_id);
  return voted;
}

pub.get("/stats", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
       SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status IN ('assigned','in_progress') THEN 1 ELSE 0 END) AS in_progress,
       SUM(CASE WHEN status = 'reopened' THEN 1 ELSE 0 END) AS reopened
     FROM reports WHERE merged_into_id IS NULL`,
  ).first<any>();
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities WHERE is_active = 1`).first<{ n: number }>();
  const citizens = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'citizen'`).first<{ n: number }>();
  const avg = await c.env.DB.prepare(
    `SELECT AVG(julianday(resolved_at) - julianday(created_at)) AS days FROM reports WHERE status = 'resolved' AND resolved_at IS NOT NULL`,
  ).first<{ days: number | null }>();
  const byCategory = await c.env.DB.prepare(
    `SELECT category, COUNT(*) AS n FROM reports WHERE merged_into_id IS NULL GROUP BY category ORDER BY n DESC`,
  ).all<{ category: string; n: number }>();

  return c.json({
    total: Number(row?.total ?? 0),
    resolved: Number(row?.resolved ?? 0),
    pending: Number(row?.pending ?? 0),
    inProgress: Number(row?.in_progress ?? 0),
    reopened: Number(row?.reopened ?? 0),
    cities: Number(cities?.n ?? 0),
    citizens: Number(citizens?.n ?? 0),
    avgResolutionDays: avg?.days ? Math.round(avg.days * 10) / 10 : null,
    byCategory: byCategory.results.map((r) => ({ category: r.category, count: Number(r.n) })),
  });
});

pub.get("/cities", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, name, state, slug, center_lat, center_lng, default_zoom FROM cities WHERE is_active = 1 ORDER BY name`,
  ).all<any>();
  return c.json({
    cities: rows.results.map((r) => ({
      id: r.id,
      name: r.name,
      state: r.state,
      slug: r.slug,
      centerLat: r.center_lat,
      centerLng: r.center_lng,
      defaultZoom: r.default_zoom,
    })),
  });
});

pub.get("/departments", async (c) => {
  const cityId = new URL(c.req.url).searchParams.get("cityId");
  const rows = await c.env.DB.prepare(
    `${cityId ? "SELECT * FROM departments WHERE city_id = ? AND is_active = 1 ORDER BY name" : "SELECT * FROM departments WHERE is_active = 1 ORDER BY name"}`,
  )
    .bind(...(cityId ? [cityId] : []))
    .all<any>();
  return c.json({
    departments: rows.results.map((d) => ({
      id: d.id,
      cityId: d.city_id,
      name: d.name,
      category: d.category,
      headName: d.head_name,
      contactEmail: d.contact_email,
    })),
  });
});

pub.get("/reports", async (c) => {
  const url = new URL(c.req.url);
  const { limit, offset } = parsePaging(url, 200, 500);
  const cityId = url.searchParams.get("cityId");
  const category = url.searchParams.get("category");
  const status = url.searchParams.get("status");
  const priority = url.searchParams.get("priority");
  const departmentId = url.searchParams.get("departmentId");
  const scope = url.searchParams.get("scope");
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const radius = Number(url.searchParams.get("radius") ?? 5000);

  const filters: string[] = ["r.is_public = 1", "r.merged_into_id IS NULL"];
  const binds: unknown[] = [];
  if (cityId) {
    filters.push("r.city_id = ?");
    binds.push(cityId);
  }
  if (category) {
    filters.push("r.category = ?");
    binds.push(category);
  }
  if (status) {
    filters.push("r.status = ?");
    binds.push(status);
  }
  if (priority) {
    filters.push("r.priority_label = ?");
    binds.push(priority);
  }
  if (departmentId) {
    filters.push("r.department_id = ?");
    binds.push(departmentId);
  }
  if (scope === "nearby" && Number.isFinite(lat) && Number.isFinite(lng)) {
    const latDelta = radius / 111320;
    const lngDelta = radius / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    filters.push("r.lat BETWEEN ? AND ? AND r.lng BETWEEN ? AND ?");
    binds.push(lat - latDelta, lat + latDelta, lng - lngDelta, lng + lngDelta);
  }

  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE ${filters.join(" AND ")} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, limit, offset)
    .all<any>();

  const viewer = c.get("user");
  const voted = await votedIds(c.env, viewer, rows.results.map((r) => r.id));
  return c.json({
    reports: rows.results.map((r) => mapReport({ ...r, has_voted: voted.has(r.id) ? 1 : 0 }, viewer)),
  });
});

pub.get("/feed", async (c) => {
  const url = new URL(c.req.url);
  const cityId = url.searchParams.get("cityId");
  const sort = url.searchParams.get("sort") ?? "recent";
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT}
      WHERE r.is_public = 1 AND r.merged_into_id IS NULL
        ${cityId ? "AND r.city_id = ?" : ""}
      ORDER BY ${sort === "votes" ? "(SELECT COUNT(*) FROM votes v WHERE v.report_id = r.id) DESC, r.created_at DESC" : "r.created_at DESC"}
      LIMIT 40`,
  )
    .bind(...(cityId ? [cityId] : []))
    .all<any>();
  const viewer = c.get("user");
  const voted = await votedIds(c.env, viewer, rows.results.map((r) => r.id));
  return c.json({
    reports: rows.results.map((r) => mapReport({ ...r, has_voted: voted.has(r.id) ? 1 : 0 }, viewer)),
  });
});

pub.get("/reports/:id", async (c) => {
  const row = await c.env.DB.prepare(`${REPORT_SELECT} WHERE r.id = ? AND r.is_public = 1`).bind(c.req.param("id")).first<any>();
  if (!row) return c.json({ error: "Report not found." }, 404);
  const comments = await c.env.DB.prepare(
    `SELECT cm.id, cm.body, cm.is_official, cm.created_at, u.full_name AS author_name, u.role AS author_role
       FROM comments cm JOIN users u ON u.id = cm.user_id
      WHERE cm.report_id = ? AND cm.is_hidden = 0 ORDER BY cm.created_at ASC`,
  )
    .bind(row.id)
    .all<any>();
  const history = await c.env.DB.prepare(
    `SELECT h.to_status, h.note, h.created_at, u.full_name AS actor_name
       FROM report_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.report_id = ? ORDER BY h.created_at`,
  )
    .bind(row.id)
    .all<any>();
  return c.json({
    report: mapReport(row, null),
    comments: comments.results.map((x: any) => ({
      id: x.id,
      body: x.body,
      isOfficial: Boolean(x.is_official),
      createdAt: x.created_at,
      authorName: x.author_name,
      authorRole: x.author_role,
    })),
    history: history.results.map((x: any) => ({
      toStatus: x.to_status,
      note: x.note,
      createdAt: x.created_at,
      actorName: x.actor_name ?? "CityCare",
    })),
  });
});

export default pub;
