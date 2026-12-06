import { Hono } from "hono";
import type { AppEnv, Env, SessionUser } from "../env";
import { currentUser, AUTHORITY } from "../auth";
import { HttpError, audit, clientIp, nid, nowIso, notify } from "../lib";
import { isAuthority, loadReport } from "./shared";

const media = new Hono<AppEnv>();

export const MEDIA_UNAVAILABLE_MESSAGE =
  "File storage is not configured, so photos, videos and voice notes cannot be uploaded or retrieved. Reports, maps, comments and status updates continue to work.";

export function mediaStorageEnabled(env: Env): boolean {
  return Boolean(env.MEDIA);
}

function requireMedia(env: Env): R2Bucket {
  if (!env.MEDIA) throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  return env.MEDIA;
}

const LIMITS: Record<string, { max: number; kinds: string[] }> = {
  photo: { max: 8 * 1024 * 1024, kinds: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/gif"] },
  video: { max: 60 * 1024 * 1024, kinds: ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"] },
  voice: { max: 15 * 1024 * 1024, kinds: ["audio/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/x-m4a", "audio/aac"] },
};

function extFor(mime: string) {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/3gpp": "3gp",
    "audio/webm": "weba",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-m4a": "m4a",
    "audio/aac": "aac",
  };
  return map[mime] ?? "bin";
}

function kindFor(mime: string): "photo" | "video" | "voice" | null {
  if (mime.startsWith("image/")) return "photo";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "voice";
  return null;
}

async function storeUpload(env: Env, prefix: string, file: File, kind: "photo" | "video" | "voice") {
  const rule = LIMITS[kind];
  if (!rule.kinds.includes(file.type)) {
    throw new HttpError(400, `Unsupported ${kind} format (${file.type || "unknown"}). Allowed: ${rule.kinds.join(", ")}`);
  }
  if (file.size <= 0) throw new HttpError(400, "Uploaded file is empty.");
  if (file.size > rule.max) {
    throw new HttpError(413, `${kind} is too large. Maximum ${Math.round(rule.max / (1024 * 1024))} MB.`);
  }
  const key = `${prefix}/${crypto.randomUUID()}.${extFor(file.type)}`;
  const bucket = requireMedia(env);
  try {
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: file.type, cacheControl: "private, max-age=0" },
      customMetadata: { originalName: file.name.slice(0, 120), kind },
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  }
  return { key, size: file.size };
}

async function serveObject(env: Env, key: string, download = false) {
  const bucket = requireMedia(env);
  let obj: R2ObjectBody | null;
  try {
    obj = await bucket.get(key);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  }
  if (!obj) throw new HttpError(404, "Media not found.");
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "private, max-age=60");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-security-policy", "default-src 'none'; sandbox");
  if (download) headers.set("content-disposition", "attachment");
  return new Response(obj.body, { headers });
}

function canUpload(user: SessionUser, reporterId: string) {
  return user.id === reporterId || isAuthority(user);
}

function blockedByCity(user: SessionUser | null, cityId: string) {
  return Boolean(
    user && isAuthority(user) && user.role !== "super_admin" && user.cityId && user.cityId !== cityId,
  );
}

media.post("/report/:id", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (blockedByCity(user, report.city_id)) throw new HttpError(403, "This report is outside your city.");
  if (!canUpload(user, report.reporter_id)) throw new HttpError(403, "You cannot attach media to this report.");
  requireMedia(c.env);

  const form = await c.req.raw.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file in the 'file' field.");
  const kind = kindFor(file.type);
  if (!kind) throw new HttpError(400, "Only images, videos and audio recordings are accepted.");

  const stored = await storeUpload(c.env, `reports/${report.id}`, file, kind);
  const id = nid("med");
  await c.env.DB.prepare(
    `INSERT INTO report_media (id, report_id, kind, storage_key, mime_type, size_bytes, caption, uploader_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, report.id, kind, stored.key, file.type, stored.size, String(form.get("caption") ?? "") || null, user.id, nowIso())
    .run();
  await c.env.DB.prepare(`UPDATE reports SET updated_at = ? WHERE id = ?`).bind(nowIso(), report.id).run();
  await audit(c.env, user, "media.upload", "report", report.id, { kind, size: stored.size }, clientIp(c.req.raw));
  return c.json({ media: { id, kind, url: `/api/media/${id}`, sizeBytes: stored.size, mimeType: file.type } }, 201);
});

media.post("/evidence/:id", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can upload resolution evidence.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "officer") {
    const assigned = await c.env.DB.prepare(
      `SELECT 1 AS ok FROM assignments WHERE report_id = ? AND is_active = 1 AND
        (officer_id = ? OR department_id = ?)`,
    )
      .bind(report.id, user.id, user.departmentId ?? "")
      .first();
    if (!assigned) throw new HttpError(403, "This report is not assigned to you or your department.");
  }
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  requireMedia(c.env);

  const form = await c.req.raw.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file in the 'file' field.");
  const kind = kindFor(file.type);
  if (!kind || kind === "voice") throw new HttpError(400, "Resolution evidence must be a photo or a video.");
  const stored = await storeUpload(c.env, `evidence/${report.id}`, file, kind);
  const id = nid("evd");
  await c.env.DB.prepare(
    `INSERT INTO resolution_evidence (id, report_id, storage_key, mime_type, kind, note, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, report.id, stored.key, file.type, kind, String(form.get("note") ?? "").slice(0, 500) || null, user.id, nowIso())
    .run();
  await notify(
    c.env,
    report.reporter_id,
    "Resolution evidence uploaded",
    `${report.ticket_no}: the department uploaded ${kind} evidence for your report.`,
    "evidence",
    report.id,
  );
  await audit(c.env, user, "evidence.upload", "report", report.id, { kind }, clientIp(c.req.raw));
  return c.json({ evidence: { id, kind, url: `/api/media/evidence/${id}` } }, 201);
});

media.get("/evidence/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT e.storage_key, r.reporter_id, r.is_public, r.city_id FROM resolution_evidence e JOIN reports r ON r.id = e.report_id WHERE e.id = ?`,
  )
    .bind(c.req.param("id"))
    .first<any>();
  if (!row) throw new HttpError(404, "Evidence not found.");
  const user = c.get("user");
  if (user && blockedByCity(user, row.city_id)) throw new HttpError(403, "This evidence is outside your city.");
  const allowed = Boolean(user && (isAuthority(user) || user.id === row.reporter_id));
  if (!(allowed || row.is_public === 1)) {
    throw new HttpError(401, "Sign in to view this evidence.");
  }
  return serveObject(c.env, row.storage_key);
});

media.get("/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT m.storage_key, r.reporter_id, r.is_public, r.city_id, r.id AS report_id FROM report_media m JOIN reports r ON r.id = m.report_id WHERE m.id = ?`,
  )
    .bind(c.req.param("id"))
    .first<any>();
  if (!row) throw new HttpError(404, "Media not found.");
  const user = c.get("user");
  if (user && blockedByCity(user, row.city_id)) throw new HttpError(403, "This media is outside your city.");
  const allowed = Boolean(user && (isAuthority(user) || user.id === row.reporter_id));
  if (!(allowed || row.is_public === 1)) {
    throw new HttpError(401, "This media belongs to a private report.");
  }
  return serveObject(c.env, row.storage_key);
});

export default media;
