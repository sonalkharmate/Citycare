import type { Priority, ReportStatus, Role, Severity } from "./types";

export const CATEGORIES = [
  { key: "roads_potholes", label: "Roads and Potholes", short: "Roads" },
  { key: "garbage_waste", label: "Garbage and Waste", short: "Garbage" },
  { key: "drainage_sewage", label: "Drainage and Sewage", short: "Drainage" },
  { key: "water_supply", label: "Water Supply", short: "Water" },
  { key: "streetlights", label: "Streetlights", short: "Streetlights" },
  { key: "pollution", label: "Pollution", short: "Pollution" },
  { key: "public_infrastructure", label: "Public Infrastructure", short: "Infrastructure" },
  { key: "other", label: "Other Civic Issues", short: "Other" },
] as const;

export const categoryLabel = (key: string) => CATEGORIES.find((c) => c.key === key)?.label ?? key;

export const STATUSES: ReportStatus[] = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "resolved",
  "reopened",
];

export const statusLabel = (status: string) =>
  status === "under_review" ? "Under Review" : status === "in_progress" ? "In Progress" : status.charAt(0).toUpperCase() + status.slice(1);

export const statusStyle: Record<string, string> = {
  submitted: "bg-oat text-ink-soft dark:bg-night-600 dark:text-[#cfd8cd]",
  under_review: "bg-[#f3e6c4] text-[#6b5316] dark:bg-[#3a3018] dark:text-[#e8d39a]",
  assigned: "bg-[#e2e8ef] text-[#2f4657] dark:bg-[#25313b] dark:text-[#b9cfe0]",
  in_progress: "bg-[#f6e3cc] text-[#8a4b12] dark:bg-[#3b2a18] dark:text-[#eabf92]",
  resolved: "bg-forest-100 text-forest-700 dark:bg-[#1d3320] dark:text-[#a9d6a9]",
  reopened: "bg-[#f6dcd8] text-[#7d2b20] dark:bg-[#3b201d] dark:text-[#eab4aa]",
};

export const priorityStyle: Record<Priority, string> = {
  low: "bg-forest-50 text-forest-700 dark:bg-[#1b2a1d] dark:text-[#a9cfa9]",
  medium: "bg-[#f0eacb] text-[#6d5a15] dark:bg-[#312c17] dark:text-[#ded49b]",
  high: "bg-[#f7e1c7] text-[#8c4a11] dark:bg-[#3a2a17] dark:text-[#eec495]",
  critical: "bg-[#f6d8d3] text-[#8a2c20] dark:bg-[#3b1f1b] dark:text-[#f0b3a8]",
};

export const severityLabel: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const ROLE_LABELS: Record<Role, string> = {
  citizen: "Citizen",
  officer: "Department Officer",
  admin: "City Admin",
  super_admin: "Super Admin",
};

export const markerColor = (status: string) =>
  ({
    submitted: "#8a8f7d",
    under_review: "#b08a3e",
    assigned: "#5f7f8f",
    in_progress: "#b9762f",
    resolved: "#2e7d32",
    reopened: "#a3483a",
  })[status] ?? "#6d7a6f";

export const relativeTime = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
