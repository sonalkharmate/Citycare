import { Hono } from "hono";
import type { AppEnv, Env } from "./env";
import { loadUser, sameOriginOnly } from "./auth";
import { HttpError, purgeExpired } from "./lib";
import { isProduction, securityHeaders } from "./security";
import authRoutes from "./routes/auth";
import reportRoutes from "./routes/reports";
import publicRoutes from "./routes/public";
import authorityRoutes from "./routes/authority";
import adminRoutes, { superAdmin } from "./routes/admin";
import aiRoutes from "./routes/ai";
import mediaRoutes, { MEDIA_UNAVAILABLE_MESSAGE, mediaStorageEnabled } from "./routes/media";
import notificationRoutes from "./routes/notifications";
import { seedDemoData } from "./seed";

export const app = new Hono<AppEnv>();

/** Applied to API responses and static assets: CSP, frame protection and MIME sniffing. */
app.use("*", async (c, next) => {
  await next();
  for (const [key, value] of Object.entries(securityHeaders(c.env))) c.header(key, value);
});

app.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

app.use("/api/*", loadUser);
app.use("/api/*", sameOriginOnly);

app.get("/api/health", (c) => c.json({ ok: true, service: "citycare-api", time: new Date().toISOString() }));

app.get("/api/config", async (c) => {
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities`).first<{ n: number }>();
  const mediaStorage = mediaStorageEnabled(c.env);
  return c.json({
    name: "CityCare",
    tagline: "Together for Better Cities.",
    configuredCities: Number(cities?.n ?? 0),
    uploadLimits: { photoMb: 8, videoMb: 60, voiceMb: 15 },
    mediaStorage,
    mediaNotice: mediaStorage ? null : MEDIA_UNAVAILABLE_MESSAGE,
  });
});

app.post("/api/bootstrap", async (c) => {
  // Demo data must never be loadable on a production deployment by default.
  if (isProduction(c.env) && c.env.ALLOW_DEMO_SEED !== "true") {
    return c.json({ error: "Not found." }, 404);
  }
  const token = c.req.header("x-seed-token");
  if (!c.env.SEED_TOKEN || token !== c.env.SEED_TOKEN) {
    return c.json({ error: "Bootstrap requires a valid seed token." }, 403);
  }
  const result = await seedDemoData(c.env);
  return c.json(result, result.seeded ? 201 : 200);
});

/** Retention cleanup for schedulers and super admins. */
app.post("/api/maintenance/cleanup", async (c) => {
  const token = c.req.header("x-maintenance-token");
  const tokenOk = Boolean(c.env.MAINTENANCE_TOKEN && token === c.env.MAINTENANCE_TOKEN);
  const sessionOk = c.get("user")?.role === "super_admin";
  if (!tokenOk && !sessionOk) return c.json({ error: "Not authorised." }, 401);
  const result = await purgeExpired(c.env);
  return c.json({ ok: true, ...result });
});

app.route("/api/auth", authRoutes);
app.route("/api/reports", reportRoutes);
app.route("/api/public", publicRoutes);
app.route("/api/authority", authorityRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/super", superAdmin);
app.route("/api/ai", aiRoutes);
app.route("/api/media", mediaRoutes);
app.route("/api/notifications", notificationRoutes);

app.notFound(async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/")) {
    return c.json({ error: `No API route for ${c.req.method} ${url.pathname}` }, 404);
  }
  const assets = (c.env as { ASSETS?: Fetcher }).ASSETS;
  if (assets) {
    let res = await assets.fetch(c.req.raw);
    if (res.status === 404 && !url.pathname.includes(".")) {
      const indexUrl = new URL(c.req.url);
      indexUrl.pathname = "/";
      indexUrl.search = "";
      res = await assets.fetch(new Request(indexUrl.toString(), c.req.raw));
    }
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: new Headers(res.headers),
    });
  }
  return c.text("CityCare API is running. Start the Vite dev server for the web app.", 200);
});

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as any);
  console.error("Unhandled error", err);
  return c.json({ error: "Something went wrong on our side. Please try again." }, 500);
});

export default {
  fetch: app.fetch,
  /** Cron trigger (see wrangler.toml [triggers]) keeps storage tidy. */
  scheduled: async (_controller: ScheduledController, env: Env, _ctx: ExecutionContext) => {
    const result = await purgeExpired(env);
    console.log("retention.cleanup", JSON.stringify(result));
  },
};
