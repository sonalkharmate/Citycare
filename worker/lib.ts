import type { Env, SessionUser } from "./env";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const nowIso = () => new Date().toISOString();

export const nid = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function audit(
  env: Env,
  actor: SessionUser | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: unknown,
  ip = "unknown",
) {
  await env.DB.prepare(
    `INSERT INTO audit_log (id, actor_id, actor_name, action, entity_type, entity_id, details, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      nid("aud"),
      actor?.id ?? null,
      actor?.fullName ?? "system",
      action,
      entityType,
      entityId,
      JSON.stringify(details ?? {}),
      ip,
      nowIso(),
    )
    .run();
}

export async function notify(
  env: Env,
  userId: string,
  title: string,
  body: string,
  kind: string,
  reportId?: string | null,
) {
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, title, body, kind, report_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(nid("ntf"), userId, title, body, kind, reportId ?? null, nowIso())
    .run();
}

/** Great-circle distance in metres. Used instead of PostGIS ST_Distance. */
export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Bounding box in degrees for a radius in metres (cheap SQL pre-filter). */
export function bbox(lat: number, lng: number, metres: number) {
  const latDelta = metres / 111320;
  const lngDelta = metres / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return { minLat: lat - latDelta, maxLat: lat + latDelta, minLng: lng - lngDelta, maxLng: lng + lngDelta };
}

export async function nextReportTicket(env: Env): Promise<string> {
  const year = new Date().getUTCFullYear();
  const name = `report_${year}`;
  await env.DB.prepare(
    `INSERT INTO counters (name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING`,
  )
    .bind(name)
    .run();
  const row = await env.DB.prepare(
    `UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value`,
  )
    .bind(name)
    .first<{ value: number }>();
  const seq = String(row?.value ?? 1).padStart(6, "0");
  return `CC-${year}-${seq}`;
}

/** Simple fixed-window limiter backed by D1 (spam and brute-force protection). */
export async function rateLimit(
  env: Env,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT window_start, count FROM rate_limits WHERE key = ?`)
    .bind(key)
    .first<{ window_start: string; count: number }>();
  if (!row) {
    await env.DB.prepare(`INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)`)
      .bind(key, new Date(now).toISOString())
      .run();
    return true;
  }
  const started = new Date(row.window_start).getTime();
  if (now - started > windowSeconds * 1000) {
    await env.DB.prepare(`UPDATE rate_limits SET window_start = ?, count = 1 WHERE key = ?`)
      .bind(new Date(now).toISOString(), key)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`).bind(key).run();
  return true;
}

/**
 * Safe retention cleanup. Runs on the cron trigger and on demand via
 * POST /api/maintenance/cleanup. Only removes data that is already past its
 * useful life: expired sessions, stale rate-limit windows and audit entries
 * older than the configured retention window (default 180 days).
 */
export interface PurgeResult {
  sessions: number;
  rateLimits: number;
  auditLogs: number;
  auditRetentionDays: number;
  ranAt: string;
}

export async function purgeExpired(env: Env): Promise<PurgeResult> {
  const now = nowIso();
  const retentionDays = Math.max(1, Number(env.AUDIT_RETENTION_DAYS ?? 180) || 180);
  const auditCutoff = new Date(Date.now() - retentionDays * 86400000).toISOString();
  const rateCutoff = new Date(Date.now() - 7 * 86400000).toISOString();

  const results = await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now),
    env.DB.prepare(`DELETE FROM rate_limits WHERE window_start < ?`).bind(rateCutoff),
    env.DB.prepare(`DELETE FROM audit_log WHERE created_at < ?`).bind(auditCutoff),
  ]);
  const changes = (result: unknown) => Number((result as { meta?: { changes?: number } })?.meta?.changes ?? 0);

  return {
    sessions: changes(results[0]),
    rateLimits: changes(results[1]),
    auditLogs: changes(results[2]),
    auditRetentionDays: retentionDays,
    ranAt: now,
  };
}

export function parsePaging(url: URL, defaultLimit = 20, maxLimit = 100) {
  const limit = Math.min(maxLimit, Math.max(1, Number(url.searchParams.get("limit") ?? defaultLimit)));
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  return { limit, offset: (page - 1) * limit, page };
}
