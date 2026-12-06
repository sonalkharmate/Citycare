#!/usr/bin/env node
/**
 * Security smoke test for a running CityCare API.
 *
 *   API_BASE=http://127.0.0.1:8787 npm run security:check
 *
 * Detects whether the target is in production mode from its CSP header and
 * applies the stricter expectations there (no inline scripts, HSTS, demo
 * accounts refused, bootstrap hidden).
 */

const BASE = (process.env.API_BASE ?? "http://127.0.0.1:8787").replace(/\/$/, "");
let failures = 0;

function check(ok, label, detail = "") {
  if (ok) {
    console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures += 1;
    console.error(`  ✕ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  console.log(`\nCityCare security check · ${BASE}\n`);

  const health = await fetch(`${BASE}/api/health`);
  check(health.status === 200, "API responds", `HTTP ${health.status}`);
  const csp = health.headers.get("content-security-policy") ?? "";
  const production = csp.includes("upgrade-insecure-requests");
  console.log(`  · environment: ${production ? "production" : "development"}\n`);

  check(csp.includes("default-src 'self'"), "CSP restricts default sources");
  check(csp.includes("frame-ancestors 'none'"), "CSP blocks framing (clickjacking)");
  check(csp.includes("object-src 'none'"), "CSP blocks plugins");
  check(csp.includes("base-uri 'self'"), "CSP pins base URI");
  check(health.headers.get("x-frame-options") === "DENY", "X-Frame-Options is DENY");
  check(health.headers.get("x-content-type-options") === "nosniff", "MIME sniffing disabled");
  check(
    (health.headers.get("referrer-policy") ?? "").startsWith("strict-origin"),
    "Referrer policy limits leakage",
  );
  check(health.headers.get("cache-control") === "no-store", "API responses are not cached");

  if (production) {
    check(!/script-src[^;]*unsafe-inline/.test(csp), "Production CSP forbids inline scripts");
    check(Boolean(health.headers.get("strict-transport-security")), "HSTS is enabled in production");
  } else {
    console.log("  · development CSP allows the Vite client (expected locally)");
  }

  const boot = await fetch(`${BASE}/api/bootstrap`, { method: "POST" });
  if (production) {
    check(boot.status === 404, "Demo bootstrap is hidden in production", `HTTP ${boot.status}`);
  } else {
    check(boot.status === 403, "Demo bootstrap requires a seed token", `HTTP ${boot.status}`);
  }

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "citizen@citycare.in", password: "CityCare@123" }),
  });
  if (production) {
    check(login.status === 403, "Demo accounts are refused in production", `HTTP ${login.status}`);
  } else {
    check(login.status === 200, "Demo accounts work locally (expected)", `HTTP ${login.status}`);
  }

  const config = await fetch(`${BASE}/api/config`);
  const configBody = config.ok ? await config.json() : null;
  check(config.status === 200 && typeof configBody?.mediaStorage === "boolean", "Config reports media storage availability", `HTTP ${config.status}`);

  const privateMedia = await fetch(`${BASE}/api/media/med_unknown`);
  check(
    [401, 404].includes(privateMedia.status),
    "Unknown/private media is not served anonymously",
    `HTTP ${privateMedia.status}`,
  );

  const mediaUpload = await fetch(`${BASE}/api/media/report/rpt_unknown`, { method: "POST" });
  check(mediaUpload.status === 401, "Media upload still requires authentication", `HTTP ${mediaUpload.status}`);

  const evidenceUpload = await fetch(`${BASE}/api/media/evidence/rpt_unknown`, { method: "POST" });
  check(evidenceUpload.status === 401, "Evidence upload still requires authentication", `HTTP ${evidenceUpload.status}`);

  const crossSite = await fetch(`${BASE}/api/auth/logout`, {
    method: "POST",
    headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
  });
  check(crossSite.status === 403, "Cross-site state changes are rejected", `HTTP ${crossSite.status}`);

  const page = await fetch(`${BASE}/`);
  check(
    (page.headers.get("content-security-policy") ?? "").includes("default-src 'self'"),
    "Static/HTML responses carry the CSP",
  );

  console.log(`\n${failures === 0 ? "All security checks passed." : `${failures} security check(s) failed.`}\n`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Security check failed to run: ${error.message}`);
  process.exitCode = 1;
});
