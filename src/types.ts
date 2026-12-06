export type Role = "citizen" | "officer" | "admin" | "super_admin";

export type ReportStatus =
  | "submitted"
  | "under_review"
  | "assigned"
  | "in_progress"
  | "resolved"
  | "reopened";

export type Severity = "low" | "medium" | "high" | "critical";
export type Priority = "low" | "medium" | "high" | "critical";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  cityId: string | null;
  departmentId: string | null;
  preferredLanguage: string;
}

export interface Profile {
  phone: string | null;
  cityName: string | null;
  departmentName: string | null;
  preferredLanguage: string;
  unreadNotifications: number;
  reportCount: number;
  resolvedCount: number;
}

export interface Report {
  id: string;
  ticketNo: string;
  title: string;
  description: string;
  category: string;
  severity: Severity;
  status: ReportStatus;
  priorityLabel: Priority;
  priorityScore: number;
  cityId: string;
  cityName: string;
  departmentId: string | null;
  departmentName: string | null;
  reporterId: string;
  reporterName: string;
  officerId?: string | null;
  officerName?: string | null;
  address: string | null;
  lat: number;
  lng: number;
  isPublic: boolean;
  isSuspicious: boolean;
  suspiciousReason: string | null;
  mergedIntoId: string | null;
  duplicateCount: number;
  reopenedCount: number;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  voteCount: number;
  commentCount: number;
  hasVoted: boolean;
  isMine: boolean;
}

export interface MediaItem {
  id: string;
  kind: "photo" | "video" | "voice";
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  createdAt: string;
  url: string;
}

export interface EvidenceItem {
  id: string;
  mimeType: string;
  kind: string;
  note: string | null;
  uploadedBy: string;
  createdAt: string;
  url: string;
}

export interface CommentItem {
  id: string;
  body: string;
  isOfficial: boolean;
  createdAt: string;
  authorName: string;
  authorRole: Role;
  isMine?: boolean;
}

export interface HistoryItem {
  id: string;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  note: string | null;
  actorName: string;
  actorRole: string | null;
  createdAt: string;
}

export interface DuplicateGroup {
  id: string;
  mode: "auto" | "manual";
  confidence: number;
  status: "active" | "reversed";
  note: string | null;
  createdAt: string;
  memberCount: number;
  members: { reportId: string; ticketNo: string; title: string; similarity: number }[];
}

export interface AiAnalysis {
  id: string;
  priorityScore: number;
  priorityLabel: Priority;
  factors: { label: string; value: number; detail: string }[];
  departmentId: string | null;
  departmentName: string | null;
  departmentConfidence: number;
  summary: string;
  duplicateCandidates: {
    reportId: string;
    score: number;
    distanceMetres: number;
    textSimilarity: number;
    title: string;
  }[];
  transcript: string | null;
  analysisNote: string;
  reviewState: "pending" | "approved" | "flagged";
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  duplicateGroups: DuplicateGroup[];
}

export interface ReportDetail {
  report: Report;
  media: MediaItem[];
  history: HistoryItem[];
  comments: CommentItem[];
  evidence: EvidenceItem[];
  ai: AiAnalysis | null;
  assignments: {
    id: string;
    note: string | null;
    createdAt: string;
    departmentName: string | null;
    officerName: string | null;
  }[];
  feedback: { rating: number; comment: string | null } | null;
  permissions: { canModerate: boolean; canReopen: boolean };
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: string;
  reportId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface PublicStats {
  total: number;
  resolved: number;
  pending: number;
  inProgress: number;
  reopened: number;
  cities: number;
  citizens: number;
  avgResolutionDays: number | null;
  byCategory: { category: string; count: number }[];
}

export interface City {
  id: string;
  name: string;
  state: string;
  slug: string;
  centerLat: number;
  centerLng: number;
  defaultZoom: number;
}

export interface Department {
  id: string;
  cityId?: string;
  name: string;
  category: string;
  headName?: string | null;
  contactEmail?: string | null;
  isActive?: boolean;
  openReports?: number;
}

export interface AiCapabilities {
  provider: {
    id: string;
    mode: "rule-based" | "external-model";
    model: string | null;
    externalModelsConfigured: boolean;
    requestedProvider: string | null;
    note: string;
  };
  live: { key: string; label: string; status: string; method: string }[];
  unavailable: { key: string; label: string; status: string; reason: string }[];
  safeguards: string[];
}

export interface AuthoritySummary {
  statusCounts: Record<string, number>;
  priorityCounts: Record<string, number>;
  assignedToMe: number;
  avgResolutionDays: number | null;
  suspicious: number;
  activeDuplicateGroups: number;
  departmentLoad: { id: string; name: string; openReports: number }[];
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  cityId: string | null;
  cityName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}
