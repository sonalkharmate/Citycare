#!/usr/bin/env node
/**
 * CityCare end-to-end demonstration workflow.
 *
 * Drives a real report through the whole civic lifecycle using the public API:
 *   citizen files report → city admin reviews & assigns → officer works it →
 *   evidence uploaded → resolved → citizen leaves feedback.
 * It also asserts that role permissions hold for each demo account.
 *
 * Usage (with the API running locally):
 *   npm run demo:flow
 *   API_BASE=https://your-demo.example npm run demo:flow
 */

const BASE = (process.env.API_BASE ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const PASSWORD = process.env.DEMO_PASSWORD ?? "CityCare@123";

const cookies = new Map();
let step = 0;
const passed = [];

function log(message) {
  console.log(message);
}

async function call(who, path, { method = "GET", body, form } = {}) {
  const headers = new Headers();
  const cookie = cookies.get(who);
  if (cookie) headers.set("cookie", cookie);
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers.set("content-type", "application/json");
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookies.set(who, setCookie.split(";")[0]);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

function check(condition, label, detail = "") {
  step += 1;
  if (!condition) {
    console.error(`  ✕ ${label}${detail ? ` — ${detail}` : ""}`);
    process.exitCode = 1;
    throw new Error(`Demo flow failed at step ${step}: ${label}`);
  }
  passed.push(label);
  console.log(`  ✓ ${String(step).padStart(2, "0")} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function signIn(who, email) {
  const res = await call(who, "/api/auth/login", { method: "POST", body: { email, password: PASSWORD } });
  if (res.status !== 200) throw new Error(`Could not sign in as ${email}: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data.user;
}

function pngBytes() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
}

async function main() {
  log(`\nCityCare demo flow · ${BASE}\n`);

  const health = await call("anon", "/api/health");
  check(health.status === 200, "API is reachable", health.data?.service ?? "");

  const csp = health.headers.get("content-security-policy") ?? "";
  check(csp.includes("frame-ancestors 'none'"), "Security headers are applied to API responses");
  check(health.headers.get("cache-control") === "no-store", "API responses are marked no-store");

  const citizen = await signIn("citizen", "citizen@citycare.in");
  check(citizen.role === "citizen", "Citizen account signs in", citizen.fullName);

  const admin = await signIn("admin", "admin@citycare.in");
  check(admin.role === "admin", "City admin signs in", `${admin.fullName} · ${admin.cityId}`);

  const officer = await signIn("officer", "roads@citycare.in");
  check(officer.role === "officer", "Department officer signs in", `${officer.fullName} · ${officer.departmentId}`);

  const superAdmin = await signIn("super", "super@citycare.in");
  check(superAdmin.role === "super_admin", "Super admin signs in", superAdmin.fullName);

  // ---------------------------------------------------------------- Create
  // Spread runs across Kothrud so a repeated demo is never auto-merged into an
  // earlier one (auto-merge only triggers within 60 m and 0.86 text similarity).
  const stamp = new Date().toISOString().slice(11, 19);
  const lat = Number((18.5074 + Math.random() * 0.006).toFixed(5));
  const lng = Number((73.8077 + Math.random() * 0.006).toFixed(5));
  const created = await call("citizen", "/api/reports", {
    method: "POST",
    body: {
      title: `Streetlight out on the Kothrud lane, demo ${stamp}`,
      description:
        "The streetlight outside the society gate has been dark for three nights. The lane is used by children returning from tuitions and by senior citizens in the evening.",
      category: "streetlights",
      severity: "high",
      address: `Kothrud, Pune (demo run ${stamp})`,
      lat,
      lng,
      locationSource: "map",
      isPublic: true,
    },
  });
  check(created.status === 201, "Citizen files a streetlight report", created.data?.report?.ticketNo);
  const report = created.data.report;
  check(Boolean(created.data.analysis?.summary), "Rule-based analysis is returned with the report");
  check(
    ["low", "medium", "high", "critical"].includes(created.data.analysis.priority.label),
    "Priority is labelled for review",
    `${created.data.analysis.priority.label} · score ${created.data.analysis.priority.score}`,
  );

  // ------------------------------------------------------------ Permissions
  const citizenQueue = await call("citizen", "/api/authority/reports");
  check(citizenQueue.status === 403, "Citizens cannot open the authority queue");

  const officerAssign = await call("officer", `/api/authority/reports/${report.id}/assign`, {
    method: "PATCH",
    body: { departmentId: "dep_roads" },
  });
  check(officerAssign.status === 403, "Officers cannot assign reports");

  const officerSuper = await call("officer", "/api/super/overview");
  check(officerSuper.status === 403, "Officers cannot read platform administration");

  const citizenAudit = await call("citizen", "/api/super/audit");
  check(citizenAudit.status === 403, "Citizens cannot read the audit log");

  // --------------------------------------------------------------- Triage
  const review = await call("admin", `/api/authority/reports/${report.id}/status`, {
    method: "PATCH",
    body: { status: "under_review", note: "Verified on site by the ward inspector." },
  });
  check(review.status === 200, "Admin moves the report to Under review");

  const departments = await call("admin", "/api/admin/departments");
  const lighting =
    (departments.data?.departments ?? []).find((d) => d.category === "streetlights") ??
    (departments.data?.departments ?? [])[0];
  check(Boolean(lighting), "Department list is available for assignment", lighting?.name);

  const officers = await call("admin", "/api/authority/officers");
  const lightingOfficer =
    (officers.data?.officers ?? []).find((o) => o.departmentId === lighting.id) ?? null;
  check(Boolean(lightingOfficer), "An officer is available in that department", lightingOfficer?.fullName);

  const assign = await call("admin", `/api/authority/reports/${report.id}/assign`, {
    method: "PATCH",
    body: { departmentId: lighting.id, officerId: lightingOfficer?.id ?? null, note: "Assigned for tonight's round." },
  });
  check(assign.status === 200, "Admin assigns the report to a department and officer", assign.data?.status);

  // ---------------------------------------------------------- Field work
  const inProgress = await call("admin", `/api/authority/reports/${report.id}/status`, {
    method: "PATCH",
    body: { status: "in_progress", note: "Lineman dispatched with a replacement LED fitting." },
  });
  check(inProgress.status === 200, "Status moves to In progress");

  const form = new FormData();
  form.append("file", new Blob([pngBytes()], { type: "image/png" }), "proof.png");
  form.append("note", "Working streetlight after replacement.");
  const evidence = await call("admin", `/api/media/evidence/${report.id}`, { method: "POST", form });
  check(evidence.status === 201, "Resolution evidence is uploaded", evidence.data?.evidence?.url);

  const resolved = await call("admin", `/api/authority/reports/${report.id}/status`, {
    method: "PATCH",
    body: { status: "resolved", note: "LED fitting replaced and tested. Please confirm the fix." },
  });
  check(resolved.status === 200, "Admin resolves the report with a note");

  // --------------------------------------------------------- Citizen closes
  const detail = await call("citizen", `/api/reports/${report.id}`);
  check(detail.status === 200 && detail.data?.report?.status === "resolved", "Citizen sees the resolved status");
  check(
    Array.isArray(detail.data?.history) && detail.data.history.length >= 4,
    "Status timeline records every step",
    `${detail.data?.history?.length} entries`,
  );
  check(
    (detail.data?.evidence ?? []).length > 0,
    "Citizen can view the uploaded evidence",
    detail.data?.evidence?.[0]?.kind,
  );

  const feedback = await call("citizen", `/api/reports/${report.id}/feedback`, {
    method: "POST",
    body: { rating: 5, comment: "Fixed the same evening. Thank you." },
  });
  check(feedback.status === 200, "Citizen leaves feedback on the resolution");

  const notifications = await call("citizen", "/api/notifications");
  const notified = (notifications.data?.notifications ?? []).some((n) => n.reportId === report.id);
  check(notified, "Citizen received notifications for the report lifecycle");

  const overview = await call("super", "/api/super/overview");
  check(overview.status === 200 && overview.data?.cities >= 2, "Super admin sees platform statistics");

  const audit = await call("super", "/api/super/audit");
  const audited = (audit.data?.entries ?? []).some(
    (entry) => entry.entityId === report.id && entry.action === "report.status",
  );
  check(audited, "Every authority action is written to the audit log");

  console.log(`\n${passed.length} checks passed. Demo report: ${report.ticketNo}\n`);
}

main().catch((error) => {
  console.error(`\n${error.message}\n`);
  process.exitCode = 1;
});
