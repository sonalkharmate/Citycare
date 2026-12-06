# CityCare — Together for Better Cities

A working civic-tech platform where citizens report public infrastructure problems and municipal
authorities triage, assign and resolve them. Four roles, real persistence, real file uploads, a real
map, and clearly-labelled AI assistance.

## Stack and platform constraints

The request asked for React + TypeScript + Tailwind (used), FastAPI + PostgreSQL/PostGIS, and a
Python-capable host.

**What is not available on this host:** the managed deployment target (Freebuff Sites) runs
Cloudflare Workers with static assets. It cannot run a Python/FastAPI server, and it does not offer
PostgreSQL or PostGIS. Its database is D1 (SQLite) and object storage is R2.

**Closest practical architecture, used here:**

| Requested | Implemented | Why |
| --- | --- | --- |
| React + TypeScript | React 19 + TypeScript + Vite | as requested |
| Tailwind CSS | Tailwind CSS v4 | as requested |
| FastAPI backend | Hono on Cloudflare Workers (TypeScript) | Python servers cannot be deployed on Sites |
| PostgreSQL + PostGIS | D1 (SQLite) with latitude/longitude, bounding-box indexes and Haversine distance | no PostGIS available; spatial queries are computed explicitly |
| Leaflet + OpenStreetMap | Leaflet 1.9 + OSM tiles | as requested |
| File storage | Cloudflare R2 bucket (`MEDIA`), served through an access-checked route | secure persistent object storage |
| AI | Transparent rule-based scoring, routing and duplicate matching; unavailable model integrations labelled | not faked |

If you need a FastAPI/PostgreSQL deployment, the API layer in `worker/routes/*` maps 1:1 onto FastAPI
routers and the SQL is portable to Postgres (add `CREATE EXTENSION postgis` and a `geography(Point)`
column to use ST_DWithin instead of the Haversine helpers in `worker/lib.ts`).

## Local development

Requirements: Node 20+, npm.

```bash
npm install

# terminal 1 — API on http://127.0.0.1:8787 (local D1 + local R2)
npm run db:schema          # create tables in the local D1 database
npx wrangler d1 execute citycare --local --file=db/schema.sql
npm run dev:api

# terminal 2 — seed demo data (only works while the users table is empty)
npm run db:seed

# terminal 3 — web app on http://127.0.0.1:5173 (proxies /api to 8787)
npm run dev
```

`npm run typecheck`, `npm run build` (client + bundled worker) are available.

### Demo accounts (seeded)

Password for every demo account: `CityCare@123`

| Role | Email |
| --- | --- |
| Citizen | citizen@citycare.in |
| Department officer | roads@citycare.in |
| City admin | admin@citycare.in |
| Super admin | super@citycare.in |

Additional seeded users: `water@citycare.in`, `sanitation@citycare.in` (officers),
`admin.nagpur@citycare.in` (Nagpur admin), `meera@citycare.in` / `arjun@citycare.in` / `fatima@citycare.in` (citizens).

Seeding is idempotent: it refuses once any user exists. The endpoint is `POST /api/bootstrap` and
requires the `x-seed-token` header to equal the `SEED_TOKEN` secret.

## Deployment (Freebuff Sites)

1. Build: `npm run build` → `dist/` (client) and `.deploy/worker.js` (bundled API).
2. Create a site, add D1 + R2 storage (`DB`, `MEDIA`) for the environment.
3. Set `SEED_TOKEN` as a secret, then deploy `freebuff.deploy.json`.
4. Run the schema against the hosted D1 (`wrangler d1 execute <name> --remote --file=db/schema.sql`),
   then POST `/api/bootstrap` with the seed token if demo content is wanted.

## Features implemented

- Role-based auth (citizen / officer / city admin / super admin) with PBKDF2-SHA256 password hashing,
  HttpOnly session cookies, rate limiting, same-origin mutation checks and server-side RBAC.
- Homepage with live database statistics, hero imagery, how-it-works, map preview and footer pages.
- Citizen dashboard, my reports, tracked issue search, interactive OSM map with category/status/
  priority filters, nearby scope, hotspot overlay, community feed with upvotes and comments.
- Report submission with text, photo, video, voice recording/file, GPS or map pin, all 8 categories,
  unique ticket number, duplicate detection, priority estimate, department suggestion and summary.
- Status timeline with six statuses, official remarks, resolution evidence uploads, citizen feedback
  and reopening.
- Authority queues with assignment, suspicious-report review, AI review, manual merges and reversible
  automatic merges. Super admin city/role management and audit log.
- 6-language interface (English, Hindi, Marathi, Tamil, Bengali, Kannada) with fallback to English.

## Known limitations

- Image-based issue detection, speech-to-text and automated before/after comparison need an external
  model endpoint and key; they are reported as `not_configured` in the UI.
- Free-text sentiment across Indic scripts is not machine-translated; the UI itself is translated.
- SMS/email delivery is not wired; notifications live in-app.
