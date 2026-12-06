import { Hono } from "hono";
import type { AppEnv } from "../env";
import {
  createSession,
  currentUser,
  deleteOtherSessions,
  destroySession,
  hashPassword,
  newSalt,
  recordLogin,
  setSessionCookie,
  validatePassword,
} from "../auth";
import { HttpError, clientIp, nowIso, nid, rateLimit, readJson, audit } from "../lib";
import { demoAccountsAllowed, isDemoAccountEmail } from "../security";
import { loginSchema, profileSchema, registerSchema, formatZodError, passwordSchema } from "../schemas";
import type { SessionUser } from "../env";

const auth = new Hono<AppEnv>();

function toSessionUser(row: any): SessionUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    cityId: row.city_id,
    departmentId: row.department_id,
    preferredLanguage: row.preferred_language,
  };
}

auth.post("/register", async (c) => {
  const ip = clientIp(c.req.raw);
  if (!(await rateLimit(c.env, `register:${ip}`, 8, 3600))) {
    throw new HttpError(429, "Too many sign-up attempts. Please try again later.");
  }
  const parsed = registerSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;

  const passwordError = validatePassword(body.password);
  if (passwordError) throw new HttpError(400, passwordError);

  const existing = await c.env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first();
  if (existing) throw new HttpError(409, "An account with this email already exists.");

  const cityId =
    body.cityId ??
    (await c.env.DB.prepare(`SELECT id FROM cities WHERE is_active = 1 ORDER BY name LIMIT 1`).first<{ id: string }>())
      ?.id;
  if (!cityId) throw new HttpError(500, "No cities are configured yet. Please contact the platform administrator.");
  const cityRow = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ? AND is_active = 1`)
    .bind(cityId)
    .first();
  if (!cityRow) throw new HttpError(400, "Selected city is not available.");

  const salt = newSalt();
  const id = nid("usr");
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, password_salt, role, city_id, department_id,
      preferred_language, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'citizen', ?, NULL, ?, 1, ?, ?)`,
  )
    .bind(
      id,
      body.email,
      body.phone || null,
      body.fullName,
      await hashPassword(body.password, salt),
      salt,
      cityId,
      body.preferredLanguage ?? "en",
      now,
      now,
    )
    .run();

  const user: SessionUser = {
    id,
    email: body.email,
    fullName: body.fullName,
    role: "citizen",
    cityId,
    departmentId: null,
    preferredLanguage: body.preferredLanguage ?? "en",
  };
  const token = await createSession(c.env, id, c.req.header("user-agent") ?? null);
  setSessionCookie(c, token);
  await recordLogin(c.env, user, ip);
  await audit(c.env, user, "auth.register", "user", id, { email: body.email }, ip);

  return c.json({
    user,
    profile: { phone: body.phone || null, cityName: null, departmentName: null },
  });
});

auth.post("/login", async (c) => {
  const ip = clientIp(c.req.raw);
  const parsed = loginSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { email, password } = parsed.data;

  if (!(await rateLimit(c.env, `login:${ip}:${email}`, 10, 600))) {
    throw new HttpError(429, "Too many sign-in attempts. Please wait 10 minutes and try again.");
  }

  const row = await c.env.DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(email).first<any>();
  if (!row) throw new HttpError(401, "Incorrect email or password.");
  if (row.is_active !== 1) throw new HttpError(403, "This account has been disabled.");
  if (!demoAccountsAllowed(c.env) && isDemoAccountEmail(row.email)) {
    throw new HttpError(403, "Demo accounts are disabled in this environment. Sign in with a real account.");
  }

  const candidate = await hashPassword(password, row.password_salt);
  if (candidate !== row.password_hash) throw new HttpError(401, "Incorrect email or password.");

  const user = toSessionUser(row);
  const token = await createSession(c.env, user.id, c.req.header("user-agent") ?? null);
  setSessionCookie(c, token);
  await recordLogin(c.env, user, ip);
  return c.json({ user });
});

auth.post("/logout", async (c) => {
  const user = c.get("user");
  await destroySession(c);
  if (user) await audit(c.env, user, "auth.logout", "user", user.id, {});
  return c.json({ ok: true });
});

auth.get("/me", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ user: null }, 200);

  const row = await c.env.DB.prepare(
    `SELECT u.phone, u.preferred_language, c.name AS city_name, d.name AS department_name,
            (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.id AND n.is_read = 0) AS unread,
            (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.id) AS report_count,
            (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.id AND r.status = 'resolved') AS resolved_count
       FROM users u
       LEFT JOIN cities c ON c.id = u.city_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.id = ?`,
  )
    .bind(user.id)
    .first<any>();

  return c.json({
    user,
    profile: {
      phone: row?.phone ?? null,
      cityName: row?.city_name ?? null,
      departmentName: row?.department_name ?? null,
      preferredLanguage: row?.preferred_language ?? user.preferredLanguage,
      unreadNotifications: Number(row?.unread ?? 0),
      reportCount: Number(row?.report_count ?? 0),
      resolvedCount: Number(row?.resolved_count ?? 0),
    },
  });
});

auth.patch("/profile", async (c) => {
  const user = currentUser(c);
  const parsed = profileSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { fullName, phone, preferredLanguage } = parsed.data;
  await c.env.DB.prepare(
    `UPDATE users SET full_name = ?, phone = ?, preferred_language = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(fullName, phone || null, preferredLanguage, nowIso(), user.id)
    .run();
  await audit(c.env, user, "profile.update", "user", user.id, { fullName, preferredLanguage }, clientIp(c.req.raw));
  return c.json({ ok: true, user: { ...user, fullName, preferredLanguage } });
});

auth.post("/password", async (c) => {
  const user = currentUser(c);
  const parsed = passwordSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const row = await c.env.DB.prepare(`SELECT password_hash, password_salt FROM users WHERE id = ?`)
    .bind(user.id)
    .first<any>();
  if (!row) throw new HttpError(404, "Account not found.");
  const policyError = validatePassword(parsed.data.newPassword);
  if (policyError) throw new HttpError(400, policyError);
  const current = await hashPassword(parsed.data.currentPassword, row.password_salt);
  if (current !== row.password_hash) throw new HttpError(400, "Current password is incorrect.");
  const salt = newSalt();
  await c.env.DB.prepare(`UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?`)
    .bind(await hashPassword(parsed.data.newPassword, salt), salt, nowIso(), user.id)
    .run();
  await deleteOtherSessions(c, user.id);
  await audit(c.env, user, "auth.password_change", "user", user.id, {}, clientIp(c.req.raw));
  return c.json({ ok: true, signedOut: false, otherSessionsSignedOut: true });
});

export default auth;
