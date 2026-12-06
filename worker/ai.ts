import { CATEGORIES, type Severity } from "./env";
import { haversine } from "./lib";

export interface AnalysisInput {
  title: string;
  description: string;
  category: string;
  severity: Severity;
  lat: number;
  lng: number;
  cityCenter: { lat: number; lng: number };
  votes: number;
  nearbyReports30d: number;
}

export interface PriorityResult {
  score: number;
  label: "low" | "medium" | "high" | "critical";
  factors: { label: string; value: number; detail: string }[];
}

const SEVERITY_POINTS: Record<Severity, number> = { low: 8, medium: 18, high: 30, critical: 42 };

/**
 * Transparent, rule-based priority estimation.
 * Every factor is returned so authorities can review and override the decision.
 */
export function estimatePriority(input: AnalysisInput): PriorityResult {
  const meta = CATEGORIES.find((c) => c.key === input.category);
  const impact = meta?.impact ?? 5;
  const votes = Math.min(12, Math.round(input.votes * 1.5));
  const frequency = Math.min(18, input.nearbyReports30d * 3);
  const distanceKm = haversine(input.lat, input.lng, input.cityCenter.lat, input.cityCenter.lng) / 1000;
  const centrality = Math.max(0, Math.round(8 - Math.min(8, distanceKm / 2.5)));
  const severity = SEVERITY_POINTS[input.severity] ?? 18;

  const raw = severity + impact + votes + frequency + centrality;
  const score = Math.max(1, Math.min(100, raw));
  const label: PriorityResult["label"] =
    score >= 80 ? "critical" : score >= 58 ? "high" : score >= 34 ? "medium" : "low";

  return {
    score,
    label,
    factors: [
      { label: "Reported severity", value: severity, detail: `${input.severity} severity` },
      { label: "Category impact", value: impact, detail: meta?.label ?? input.category },
      { label: "Citizen support", value: votes, detail: `${input.votes} upvote(s)` },
      {
        label: "Local frequency",
        value: frequency,
        detail: `${input.nearbyReports30d} reports within 300 m in the last 30 days`,
      },
      {
        label: "Location weight",
        value: centrality,
        detail: `${distanceKm.toFixed(1)} km from city centre`,
      },
    ],
  };
}

export function recommendDepartment(
  category: string,
  departments: { id: string; name: string; category: string }[],
): { departmentId: string | null; confidence: number; reason: string } {
  const meta = CATEGORIES.find((c) => c.key === category);
  if (!meta) return { departmentId: null, confidence: 0, reason: "Unknown category" };
  const direct = departments.find((d) => d.category === meta.departmentCategory);
  if (direct) {
    return {
      departmentId: direct.id,
      confidence: 0.82,
      reason: `Category "${meta.label}" maps to ${direct.name}`,
    };
  }
  const fallback = departments.find((d) => d.category === "other") ?? departments[0];
  return fallback
    ? { departmentId: fallback.id, confidence: 0.4, reason: `No direct department; routed to ${fallback.name}` }
    : { departmentId: null, confidence: 0, reason: "No departments configured for this city" };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(text: string): Set<string> {
  const padded = ` ${normalize(text)} `;
  const grams = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) grams.add(padded.slice(i, i + 3));
  return grams;
}

export function textSimilarity(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const g of A) if (B.has(g)) shared++;
  return shared / (A.size + B.size - shared);
}

export interface DuplicateCandidate {
  reportId: string;
  score: number;
  distanceMetres: number;
  textSimilarity: number;
  title: string;
}

export function scoreDuplicate(
  input: { title: string; description: string; category: string; lat: number; lng: number },
  candidate: { id: string; title: string; description: string; category: string; lat: number; lng: number },
): DuplicateCandidate {
  const distance = haversine(input.lat, input.lng, candidate.lat, candidate.lng);
  const sim = textSimilarity(`${input.title} ${input.description}`, `${candidate.title} ${candidate.description}`);
  const distanceScore = Math.max(0, 1 - distance / 350);
  const sameCategory = input.category === candidate.category ? 1 : 0;
  const score = 0.55 * sim + 0.33 * distanceScore + 0.12 * sameCategory;
  return {
    reportId: candidate.id,
    score: Math.round(score * 100) / 100,
    distanceMetres: Math.round(distance),
    textSimilarity: Math.round(sim * 100) / 100,
    title: candidate.title,
  };
}

export const AUTO_MERGE_THRESHOLD = 0.86;
export const REVIEW_THRESHOLD = 0.55;
export const AUTO_MERGE_MAX_METRES = 60;

export function summarizeReport(input: {
  title: string;
  description: string;
  category: string;
  severity: string;
  address: string | null;
  votes: number;
}): string {
  const meta = CATEGORIES.find((c) => c.key === input.category);
  const clean = input.description.replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const trimmed = firstSentence.length > 190 ? `${firstSentence.slice(0, 187)}...` : firstSentence;
  const place = input.address ? ` at ${input.address}` : "";
  return `${meta?.label ?? input.category} issue${place}. ${trimmed} Reported severity: ${input.severity}. Citizen support: ${input.votes} upvote(s).`;
}

/** Keyword-based category hint. Rule-based and always shown as a suggestion, never auto-applied silently. */
export function suggestCategory(text: string, fallback = "other"): { category: string; confidence: number } {
  const haystack = ` ${normalize(text)} `;
  let best = { category: fallback, hits: 0 };
  for (const meta of CATEGORIES) {
    let hits = 0;
    for (const kw of meta.keywords) if (haystack.includes(normalize(kw))) hits++;
    if (hits > best.hits) best = { category: meta.key, hits };
  }
  return {
    category: best.category,
    confidence: best.hits ? Math.min(0.9, 0.45 + best.hits * 0.15) : 0,
  };
}
