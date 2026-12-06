import type { Env } from "./env";

/**
 * Environment helpers and security headers for every response (API and static assets).
 *
 * The policy is deliberately strict in production:
 *  - scripts only from the same origin (the Vite build emits no inline scripts),
 *  - styles from the same origin plus Leaflet's inline style attributes and Google Fonts CSS,
 *  - images from the app, data/blob URLs (Leaflet markers, previews) and OpenStreetMap tiles,
 *  - audio/video from the app and blob URLs (voice notes and evidence playback),
 *  - no framing, no external form posts, no plugins.
 *
 * Development additionally allows the Vite dev client (inline preamble + HMR websocket).
 */

export const isProduction = (env: Env) => env.ENVIRONMENT === "production";

export const DEMO_EMAIL_DOMAIN = "citycare.in";

/** Demo accounts exist only for local/staging demonstrations. */
export function demoAccountsAllowed(env: Env): boolean {
  return !isProduction(env) || env.DEMO_MODE === "true";
}

export function isDemoAccountEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}

export function contentSecurityPolicy(env: Env): string {
  const dev = !isProduction(env);
  const script = dev ? "'self' 'unsafe-inline'" : "'self'";
  const connect = dev
    ? "'self' ws://127.0.0.1:5173 ws://localhost:5173 http://127.0.0.1:8787 http://localhost:8787"
    : "'self'";
  const directives = [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org",
    "media-src 'self' blob:",
    `connect-src ${connect}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  if (!dev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(env: Env): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": contentSecurityPolicy(env),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "geolocation=(self), microphone=(self), camera=(self), payment=()",
  };
  if (isProduction(env)) {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}
