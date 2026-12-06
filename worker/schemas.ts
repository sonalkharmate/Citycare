import { z } from "zod";
import { CATEGORY_KEYS, SEVERITIES } from "./env";

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,16}$/)
    .optional()
    .or(z.literal("")),
  password: z.string().min(8).max(128),
  cityId: z.string().min(1).optional(),
  preferredLanguage: z.string().min(2).max(5).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(1).max(128),
});

export const reportSchema = z.object({
  title: z.string().trim().min(6).max(120),
  description: z.string().trim().min(20).max(4000),
  category: z.enum(CATEGORY_KEYS as [string, ...string[]]),
  severity: z.enum(SEVERITIES as unknown as [string, ...string[]]),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  locationSource: z.enum(["gps", "map", "manual"]).default("map"),
  accuracy: z.number().min(0).max(100000).optional(),
  isPublic: z.boolean().default(true),
});

export const commentSchema = z.object({
  body: z.string().trim().min(2).max(1000),
});

export const statusSchema = z.object({
  status: z.enum(["under_review", "assigned", "in_progress", "resolved", "reopened"]),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const assignSchema = z.object({
  departmentId: z.string().min(1),
  officerId: z.string().min(1).optional().nullable(),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const suspiciousSchema = z.object({
  isSuspicious: z.boolean(),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,16}$/).optional().or(z.literal("")),
  preferredLanguage: z.string().min(2).max(5),
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export const departmentSchema = z.object({
  cityId: z.string().min(1).optional(),
  name: z.string().trim().min(3).max(80),
  category: z.string().trim().min(2).max(40),
  headName: z.string().trim().max(80).optional().or(z.literal("")),
  contactEmail: z.string().trim().email().max(160).optional().or(z.literal("")),
});

export const citySchema = z.object({
  name: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  centerLat: z.number().min(-90).max(90),
  centerLng: z.number().min(-180).max(180),
});

export const roleSchema = z.object({
  role: z.enum(["citizen", "officer", "admin", "super_admin"]).optional(),
  cityId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const aiReviewSchema = z.object({
  state: z.enum(["approved", "flagged", "pending"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const mergeSchema = z.object({
  canonicalReportId: z.string().min(3),
  memberReportIds: z.array(z.string().min(3)).min(1).max(20),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) return "Invalid input.";
  const field = first.path.join(".");
  return field ? `${field}: ${first.message}` : first.message;
}
