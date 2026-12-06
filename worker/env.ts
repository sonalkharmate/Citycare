export interface Env {
  DB: D1Database;
  /**
   * Optional R2 binding. Absent on deployments that have not configured object storage.
   * Media routes stay mounted and keep their access checks; they return HTTP 503 instead of storing or serving bytes.
   */
  MEDIA?: R2Bucket;
  /** Required to call POST /api/bootstrap (demo dataset). */
  SEED_TOKEN?: string;
  /** "development" | "production". Anything other than production is treated as local. */
  ENVIRONMENT?: string;
  /** Set to "true" only for a deliberately hosted demo deployment. Disables the production demo-account block. */
  DEMO_MODE?: string;
  /** Set to "true" to allow demo seeding even when ENVIRONMENT=production. */
  ALLOW_DEMO_SEED?: string;
  /** Allows a scheduler to trigger POST /api/maintenance/cleanup without a session. */
  MAINTENANCE_TOKEN?: string;
  /** Audit-log retention window in days (default 180). */
  AUDIT_RETENTION_DAYS?: string;
  /** Reserved for a future external AI provider (see worker/ai-provider.ts). */
  AI_PROVIDER?: string;
  AI_API_KEY?: string;
}

export type Role = "citizen" | "officer" | "admin" | "super_admin";

export type Locale = "en" | "hi" | "mr" | "ta" | "bn" | "kn";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  cityId: string | null;
  departmentId: string | null;
  preferredLanguage: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser | null };
};

export const ROLES: Role[] = ["citizen", "officer", "admin", "super_admin"];

export interface CategoryMeta {
  key: string;
  label: string;
  impact: number;
  departmentCategory: string;
  keywords: string[];
}

export const CATEGORIES: CategoryMeta[] = [
  {
    key: "roads_potholes",
    label: "Roads and Potholes",
    impact: 10,
    departmentCategory: "roads_potholes",
    keywords: ["pothole", "road", "tar", "crack", "asphalt", "speed breaker", "gaddha", "sadak"],
  },
  {
    key: "garbage_waste",
    label: "Garbage and Waste",
    impact: 8,
    departmentCategory: "garbage_waste",
    keywords: ["garbage", "trash", "waste", "dump", "litter", "bin", "kachra", "sweeping"],
  },
  {
    key: "drainage_sewage",
    label: "Drainage and Sewage",
    impact: 12,
    departmentCategory: "drainage_sewage",
    keywords: ["drain", "sewage", "sewer", "nallah", "overflow", "manhole", "flood", "gutter"],
  },
  {
    key: "water_supply",
    label: "Water Supply",
    impact: 12,
    departmentCategory: "water_supply",
    keywords: ["water", "pipeline", "leak", "tap", "supply", "tank", "pani", "borewell"],
  },
  {
    key: "streetlights",
    label: "Streetlights",
    impact: 8,
    departmentCategory: "streetlights",
    keywords: ["streetlight", "street light", "lamp", "light", "pole", "dark", "bulb"],
  },
  {
    key: "pollution",
    label: "Pollution",
    impact: 9,
    departmentCategory: "pollution",
    keywords: ["pollution", "smoke", "dust", "burning", "noise", "air", "industrial"],
  },
  {
    key: "public_infrastructure",
    label: "Public Infrastructure",
    impact: 7,
    departmentCategory: "roads_potholes",
    keywords: ["footpath", "pavement", "bridge", "park", "bench", "playground", "railing", "signage"],
  },
  {
    key: "other",
    label: "Other Civic Issues",
    impact: 5,
    departmentCategory: "other",
    keywords: [],
  },
];

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
export const categoryMeta = (key: string) => CATEGORIES.find((c) => c.key === key);

export const STATUSES = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "resolved",
  "reopened",
] as const;

export type Status = (typeof STATUSES)[number];

export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const OPEN_STATUSES: Status[] = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "reopened",
];
