import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env, Role, SessionUser } from "./env";
import { HttpError, nid, nowIso, audit } from "./lib";

const ITERATIONS = 150_000;
const SESSION_COOKIE = "cc_session";
const SESSION_DAYS = 30;

const enc = new TextEncoder();

function toB64(bytes: ArrayBuffer): string {
  const arr = new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return toB64(bits);
}

export function newSalt(): string {
  return toB64(crypto.getRandomValues(new Uint8Array(16)).buffer);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return toB64(digest);
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Za-z]/.test(password)) return "Password must contain a letter.";
  if (!/[0-9]/.test(password)) return "Password must contain a number.";
  return null;
}

export function setSessionCookie(c: Context<AppEnv>, token: string) {
  const proto = c.req.header("x-forwarded-proto") || new URL(c.req.url).protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  c.header(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`,
  );
}

export function clearSessionCookie(c: Context<AppEnv>) {
  c.header("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function createSession(env: Env, userId: string, userAgent: string | null) {
  const token = toB64(crypto.getRandomValues(new Uint8Array(32)).buffer).replace(/[^a-zA-Z0-9]/g, "");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(nid("ses"), userId, await sha256(token), userAgent, nowIso(), expires)
    .run();
  return token;
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("user", null);
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (token) {
    const row = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.city_id, u.department_id, u.preferred_language,
              s.expires_at, u.is_active
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`,
    )
      .bind(await sha256(token))
      .first<{
        id: string;
        email: string;
        full_name: string;
        role: Role;
        city_id: string | null;
        department_id: string | null;
        preferred_language: string;
        expires_at: string;
        is_active: number;
      }>();

    if (row && row.is_active === 1 && new Date(row.expires_at).getTime() > Date.now()) {
      const user: SessionUser = {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        cityId: row.city_id,
        departmentId: row.department_id,
        preferredLanguage: row.preferred_language,
      };
      c.set("user", user);
    }
  }
  await next();
};

export const currentUser = (c: Context<AppEnv>): SessionUser => {
  const user = c.get("user");
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  return user;
};

export const requireRole =
  (...roles: Role[]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const user = currentUser(c);
    if (!roles.includes(user.role)) {
      throw new HttpError(403, "Your account does not have access to this action.");
    }
    await next();
  };

export const AUTHORITY: Role[] = ["officer", "admin", "super_admin"];

/** Rejects cross-site state-changing requests (defence in depth on top of SameSite). */
export const sameOriginOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method;
  if (method !== "GET" && method !== "HEAD") {
    if (c.req.header("sec-fetch-site") === "cross-site") {
      throw new HttpError(403, "Cross-site request blocked.");
    }
    const origin = c.req.header("origin");
    const host = c.req.header("host");
    if (origin && host) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        throw new HttpError(403, "Invalid request origin.");
      }
      if (originHost !== host) throw new HttpError(403, "Cross-site request blocked.");
    }
  }
  await next();
};

export async function deleteOtherSessions(c: Context<AppEnv>, userId: string) {
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (!token) return;
  const hash = await sha256(token);
  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
    .bind(userId, hash)
    .run();
}

export async function destroySession(c: Context<AppEnv>) {
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (token) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`)
      .bind(await sha256(token))
      .run();
  }
  clearSessionCookie(c);
}

export async function recordLogin(env: Env, user: SessionUser, ip: string) {
  await env.DB.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).bind(nowIso(), user.id).run();
  await audit(env, user, "auth.login", "user", user.id, {}, ip);
}
