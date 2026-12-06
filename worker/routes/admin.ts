import { Hono } from "hono";
import type { AppEnv, Role } from "../env";
import { currentUser, requireRole } from "../auth";
import { HttpError, audit, clientIp, nid, nowIso, readJson } from "../lib";
import { citySchema, departmentSchema, formatZodError, roleSchema } from "../schemas";

const admin = new Hono<AppEnv>();
admin.use("*", requireRole("admin", "super_admin"));

admin.get("/users", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const role = url.searchParams.get("role");
  const q = url.searchParams.get("q");
  const filters = ["1 = 1"];
  const binds: unknown[] = [];
  if (user.role === "admin") {
    filters.push("u.city_id = ?");
    binds.push(user.cityId ?? "");
  }
  if (role) {
    filters.push("u.role = ?");
    binds.push(role);
  }
  if (q) {
    filters.push("(u.full_name LIKE ? OR u.email LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`);
  }
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.city_id, u.department_id,
            c.name AS city_name, d.name AS department_name, u.created_at, u.last_login_at
       FROM users u LEFT JOIN cities c ON c.id = u.city_id LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${filters.join(" AND ")} ORDER BY u.created_at DESC LIMIT 200`,
  )
    .bind(...binds)
    .all<any>();
  return c.json({
    users: rows.results.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isActive: Boolean(u.is_active),
      cityId: u.city_id,
      cityName: u.city_name,
      departmentId: u.department_id,
      departmentName: u.department_name,
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at,
    })),
  });
});

admin.patch("/users/:id", async (c) => {
  const actor = currentUser(c);
  const target = await c.env.DB.prepare(`SELECT id, role, city_id, department_id FROM users WHERE id = ?`).bind(c.req.param("id")).first<any>();
  if (!target) throw new HttpError(404, "User not found.");
  if (target.id === actor.id) throw new HttpError(400, "You cannot change your own role or status.");

  const parsed = roleSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { role, cityId, departmentId, isActive } = parsed.data;

  if (actor.role === "admin") {
    if (target.role !== "citizen" && target.role !== "officer") {
      throw new HttpError(403, "City admins can only manage citizens and officers.");
    }
    if (target.city_id !== actor.cityId) throw new HttpError(403, "This user is outside your city.");
    if (role && !["citizen", "officer"].includes(role as Role)) {
      throw new HttpError(403, "City admins cannot grant administrator roles.");
    }
    if (cityId && cityId !== actor.cityId) throw new HttpError(403, "You can only assign users in your city.");
  }

  const nextRole = (role as Role | undefined) ?? target.role;
  const nextCity = cityId === undefined ? target.city_id : cityId;
  const nextDept = departmentId === undefined ? target.department_id : departmentId;
  const nextActive = isActive === undefined ? undefined : isActive ? 1 : 0;

  if (nextDept) {
    const dept = await c.env.DB.prepare(`SELECT id, city_id FROM departments WHERE id = ?`)
      .bind(nextDept)
      .first<any>();
    if (!dept) throw new HttpError(404, "Department not found.");
    if (nextCity && dept.city_id !== nextCity) {
      throw new HttpError(400, "Department belongs to a different city than the user.");
    }
  }
  if (nextRole === "officer" && !nextDept) {
    throw new HttpError(400, "Officers must belong to a department.");
  }

  await c.env.DB.prepare(
    `UPDATE users SET role = ?, city_id = ?, department_id = ?,
       is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?`,
  )
    .bind(nextRole, nextCity ?? null, nextDept ?? null, nextActive ?? null, nowIso(), target.id)
    .run();

  if (nextActive === 0) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(target.id).run();
  }
  await audit(c.env, actor, "user.update", "user", target.id, { role: nextRole, isActive, cityId: nextCity }, clientIp(c.req.raw));
  return c.json({ ok: true });
});

admin.get("/departments", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT d.*, (SELECT COUNT(*) FROM reports r WHERE r.department_id = d.id AND r.status != 'resolved') AS open_reports
       FROM departments d ${user.role === "super_admin" ? "" : "WHERE d.city_id = ?"} ORDER BY d.name`,
  )
    .bind(...(user.role === "super_admin" ? [] : [user.cityId ?? ""]))
    .all<any>();
  return c.json({
    departments: rows.results.map((d) => ({
      id: d.id,
      cityId: d.city_id,
      name: d.name,
      category: d.category,
      headName: d.head_name,
      contactEmail: d.contact_email,
      isActive: Boolean(d.is_active),
      openReports: Number(d.open_reports),
    })),
  });
});

admin.post("/departments", async (c) => {
  const user = currentUser(c);
  const parsed = departmentSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const cityId = user.role === "super_admin" ? (body.cityId ?? user.cityId) : user.cityId;
  if (!cityId) throw new HttpError(400, "Select a city for this department.");
  const city = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ?`).bind(cityId).first();
  if (!city) throw new HttpError(404, "City not found.");
  const id = nid("dep");
  await c.env.DB.prepare(
    `INSERT INTO departments (id, city_id, name, category, contact_email, head_name, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
  )
    .bind(id, cityId, body.name, body.category, body.contactEmail || null, body.headName || null, nowIso())
    .run();
  await audit(c.env, user, "department.create", "department", id, body, clientIp(c.req.raw));
  return c.json({ id }, 201);
});

admin.patch("/departments/:id", async (c) => {
  const user = currentUser(c);
  const dept = await c.env.DB.prepare(`SELECT id, city_id, is_active FROM departments WHERE id = ?`).bind(c.req.param("id")).first<any>();
  if (!dept) throw new HttpError(404, "Department not found.");
  if (user.role === "admin" && dept.city_id !== user.cityId) throw new HttpError(403, "Department is outside your city.");
  const body = await readJson<{ name?: string; headName?: string; contactEmail?: string; isActive?: boolean }>(c.req.raw);
  await c.env.DB.prepare(
    `UPDATE departments SET name = COALESCE(?, name), head_name = COALESCE(?, head_name),
       contact_email = COALESCE(?, contact_email), is_active = COALESCE(?, is_active) WHERE id = ?`,
  )
    .bind(
      body.name ?? null,
      body.headName ?? null,
      body.contactEmail ?? null,
      body.isActive === undefined ? null : body.isActive ? 1 : 0,
      dept.id,
    )
    .run();
  await audit(c.env, user, "department.update", "department", dept.id, body, clientIp(c.req.raw));
  return c.json({ ok: true });
});

export const superAdmin = new Hono<AppEnv>();
superAdmin.use("*", requireRole("super_admin"));

superAdmin.get("/cities", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM reports r WHERE r.city_id = c.id) AS report_count,
            (SELECT COUNT(*) FROM users u WHERE u.city_id = c.id) AS user_count
       FROM cities c ORDER BY c.name`,
  ).all<any>();
  return c.json({
    cities: rows.results.map((r) => ({
      id: r.id,
      name: r.name,
      state: r.state,
      slug: r.slug,
      centerLat: r.center_lat,
      centerLng: r.center_lng,
      isActive: Boolean(r.is_active),
      reportCount: Number(r.report_count),
      userCount: Number(r.user_count),
    })),
  });
});

superAdmin.post("/cities", async (c) => {
  const user = currentUser(c);
  const parsed = citySchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const id = nid("cty");
  await c.env.DB.prepare(
    `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 12, 1, ?)`,
  )
    .bind(id, body.name, body.state, slug, body.centerLat, body.centerLng, nowIso())
    .run();

  const starters: { name: string; category: string }[] = [
    { name: "Roads and Infrastructure", category: "roads_potholes" },
    { name: "Sanitation and Waste", category: "garbage_waste" },
    { name: "Water Supply", category: "water_supply" },
    { name: "Drainage and Sewerage", category: "drainage_sewage" },
    { name: "Street Lighting", category: "streetlights" },
    { name: "Pollution Control", category: "pollution" },
    { name: "General Civic Works", category: "other" },
  ];
  await c.env.DB.batch(
    starters.map((d) =>
      c.env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`,
      ).bind(nid("dep"), id, d.name, d.category, nowIso()),
    ),
  );
  await audit(c.env, user, "city.create", "city", id, body, clientIp(c.req.raw));
  return c.json({ id, slug }, 201);
});

superAdmin.patch("/cities/:id", async (c) => {
  const user = currentUser(c);
  const body = await readJson<{ isActive?: boolean; centerLat?: number; centerLng?: number; defaultZoom?: number }>(c.req.raw);
  const city = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ?`).bind(c.req.param("id")).first();
  if (!city) throw new HttpError(404, "City not found.");
  await c.env.DB.prepare(
    `UPDATE cities SET is_active = COALESCE(?, is_active), center_lat = COALESCE(?, center_lat),
       center_lng = COALESCE(?, center_lng), default_zoom = COALESCE(?, default_zoom) WHERE id = ?`,
  )
    .bind(
      body.isActive === undefined ? null : body.isActive ? 1 : 0,
      body.centerLat ?? null,
      body.centerLng ?? null,
      body.defaultZoom ?? null,
      c.req.param("id"),
    )
    .run();
  await audit(c.env, user, "city.update", "city", c.req.param("id"), body, clientIp(c.req.raw));
  return c.json({ ok: true });
});

superAdmin.get("/audit", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 150`,
  ).all<any>();
  return c.json({
    entries: rows.results.map((a) => ({
      id: a.id,
      actorName: a.actor_name,
      action: a.action,
      entityType: a.entity_type,
      entityId: a.entity_id,
      details: a.details,
      ip: a.ip,
      createdAt: a.created_at,
    })),
  });
});

superAdmin.get("/overview", async (c) => {
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities`).first<{ n: number }>();
  const users = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first<{ n: number }>();
  const officers = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'officer'`).first<{ n: number }>();
  const admins = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role IN ('admin','super_admin')`).first<{ n: number }>();
  const reports = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM reports`).first<{ n: number }>();
  return c.json({
    cities: Number(cities?.n ?? 0),
    users: Number(users?.n ?? 0),
    officers: Number(officers?.n ?? 0),
    admins: Number(admins?.n ?? 0),
    reports: Number(reports?.n ?? 0),
  });
});

export default admin;
