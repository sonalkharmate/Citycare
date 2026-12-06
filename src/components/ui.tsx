import type { ReactNode } from "react";
import { statusLabel } from "../constants";
import type { Priority, ReportStatus } from "../types";
import { X } from "./Icons";

export function Logo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`relative flex h-9 w-9 items-center justify-center rounded-[11px] ${
          light ? "bg-[#f4f2e6]/12 text-sage ring-1 ring-inset ring-[#f4f2e6]/25" : "bg-bottle text-sage dark:bg-[#1d3a2f]"
        }`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.2c2.6 1.6 4.2 4 4.2 6.8 0 2.4-1.1 4.4-2.5 5.8v3.4h-3.4v-3.4c-1.4-1.4-2.5-3.4-2.5-5.8 0-2.8 1.6-5.2 4.2-6.8Z"
            fill="currentColor"
            opacity="0.92"
          />
          <path d="M12 9.4v9.8M6 20.6h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
          <circle cx="12" cy="8.2" r="1.5" fill="#14342a" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-none">
          <span
            className={`cc-serif block text-[22px] leading-none ${
              light ? "text-[#f6f3ea]" : "text-ink dark:text-[#f2f5ea]"
            }`}
          >
            CityCare
          </span>
          <span
            className={`mt-1 hidden text-[8px] font-bold uppercase tracking-[0.26em] sm:block ${
              light ? "text-[#cfd8c4]/80" : "text-ink-muted dark:text-[#94a396]"
            }`}
          >
            Together for better cities
          </span>
        </span>
      )}
    </span>
  );
}

const STATUS_TONE: Record<string, { text: string; dot: string }> = {
  submitted: { text: "text-ink-soft dark:text-[#b6c1b7]", dot: "bg-ink-muted" },
  under_review: { text: "text-[#6b5316] dark:text-[#e8d39a]", dot: "bg-brass" },
  assigned: { text: "text-[#2f4657] dark:text-[#b9cfe0]", dot: "bg-[#5f7f8f]" },
  in_progress: { text: "text-[#8a4b12] dark:text-[#eabf92]", dot: "bg-[#b9762f]" },
  resolved: { text: "text-forest-700 dark:text-[#a9d6a9]", dot: "bg-forest-500" },
  reopened: { text: "text-[#7d2b20] dark:text-[#eab4aa]", dot: "bg-clay" },
};

export function StatusPill({ status }: { status: ReportStatus | string }) {
  const tone = STATUS_TONE[status] ?? STATUS_TONE.submitted;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.14em] ${tone.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

export function PriorityPill({ priority }: { priority: Priority | string }) {
  const key = (priority as Priority) ?? "medium";
  const tone =
    key === "critical"
      ? "text-[#8a2c20] dark:text-[#f0b3a8]"
      : key === "high"
        ? "text-[#8c4a11] dark:text-[#eec495]"
        : key === "medium"
          ? "text-[#6d5a15] dark:text-[#ded49b]"
          : "text-forest-700 dark:text-[#a9cfa9]";
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] ${tone}`}>
      <span className="h-1 w-3 rounded-full bg-current opacity-70" aria-hidden="true" />
      {String(priority)}
    </span>
  );
}

export function Metric({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="group border-t border-oat/80 pt-4 dark:border-night-600">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted dark:text-[#94a396]">{label}</p>
      <p
        className={`cc-num mt-2 text-[38px] leading-none ${
          accent ? "text-forest-700 dark:text-sage" : "text-ink dark:text-[#f2f5ea]"
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-2 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">{hint}</p>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "green" | "amber";
}) {
  return (
    <div className="cc-card cc-card-hover p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted dark:text-[#94a396]">{label}</p>
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            tone === "green" ? "bg-forest-500" : tone === "amber" ? "bg-brass" : "bg-oat-dark"
          }`}
          aria-hidden="true"
        />
      </div>
      <p className="cc-num mt-3 text-[34px] leading-none text-ink dark:text-[#f2f5ea]">{value}</p>
      {hint && <p className="mt-2 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">{hint}</p>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-12 text-sm text-ink-muted dark:text-[#8b9a8e]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-200 border-t-forest-500" />
      {label ?? "Loading…"}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border-t border-oat/80 py-14 dark:border-night-600">
      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-oat text-forest-600 dark:border-night-600 dark:text-sage">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.4" />
        </svg>
      </span>
      <h3 className="cc-serif text-[26px] text-ink dark:text-[#f2f5ea]">{title}</h3>
      <p className="max-w-md text-sm text-ink-muted dark:text-[#94a396]">{body}</p>
      {action}
    </div>
  );
}

export function AlertBox({ tone = "error", children }: { tone?: "error" | "success" | "info" | "warning"; children: ReactNode }) {
  const tones = {
    error: "border-l-[#a9502f] text-[#7d2b20] dark:text-[#f0b3a8]",
    success: "border-l-forest-500 text-forest-700 dark:text-[#b7dcb6]",
    info: "border-l-brass text-ink-soft dark:text-[#cfd8cd]",
    warning: "border-l-[#b9762f] text-[#7a5a12] dark:text-[#e8d39a]",
  };
  return (
    <div
      className={`rounded-r-[10px] border border-oat/70 border-l-2 bg-ivory/80 px-4 py-3 text-[13.5px] dark:border-night-600 dark:bg-night-800/70 ${tones[tone]}`}
    >
      {children}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bottle-deep/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${width} max-h-[92vh] overflow-y-auto rounded-t-[24px] border border-oat bg-ivory p-6 shadow-pop sm:rounded-[24px] dark:border-night-600 dark:bg-night-800`}
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-oat/70 pb-4 dark:border-night-600">
          <h2 className="cc-serif text-[26px] text-ink dark:text-[#f2f5ea]">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-ink-muted transition hover:bg-parchment dark:hover:bg-night-700"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = "left",
  light = false,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  align?: "left" | "center";
  light?: boolean;
}) {
  return (
    <div className={`${align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}`}>
      {eyebrow && (
        <p
          className={`mb-3 flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.24em] ${
            light ? "text-[#d9c79c]" : "text-forest-700 dark:text-sage"
          } ${align === "center" ? "justify-center" : ""}`}
        >
          <span className={`h-px w-6 ${light ? "bg-[#d9c79c]/60" : "bg-brass/70"}`} aria-hidden="true" />
          {eyebrow}
        </p>
      )}
      <h2
        className={`cc-serif text-[34px] leading-[1.05] sm:text-[44px] ${
          light ? "text-[#f6f3ea]" : "text-ink dark:text-[#f2f5ea]"
        }`}
      >
        {title}
      </h2>
      {body && (
        <p className={`mt-4 text-[15px] leading-relaxed ${light ? "text-[#e2e8da]/80" : "text-ink-soft dark:text-[#a9b6ac]"}`}>
          {body}
        </p>
      )}
    </div>
  );
}
