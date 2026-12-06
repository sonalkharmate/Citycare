import { Hono } from "hono";
import type { AppEnv } from "../env";
import { currentUser } from "../auth";
import { nowIso } from "../lib";

const notifications = new Hono<AppEnv>();

notifications.get("/", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, kind, report_id, is_read, created_at FROM notifications
      WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all<any>();
  const unread = rows.results.filter((r) => r.is_read === 0).length;
  return c.json({
    unread,
    notifications: rows.results.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      kind: r.kind,
      reportId: r.report_id,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    })),
  });
});

notifications.post("/read-all", async (c) => {
  const user = currentUser(c);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`)
    .bind(user.id)
    .run();
  return c.json({ ok: true, at: nowIso() });
});

notifications.post("/:id/read", async (c) => {
  const user = currentUser(c);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .bind(c.req.param("id"), user.id)
    .run();
  return c.json({ ok: true });
});

export default notifications;
