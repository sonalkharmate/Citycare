import { Link } from "react-router-dom";
import type { Report } from "../types";
import { categoryLabel, relativeTime } from "../constants";
import { PriorityPill, StatusPill } from "./ui";
import { ArrowUpRight, MapPin, ThumbUp } from "./Icons";

export default function ReportCard({ report, baseHref = "/reports" }: { report: Report; baseHref?: string }) {
  return (
    <article className="group relative flex h-full flex-col rounded-[18px] border border-oat/80 bg-ivory p-5 transition duration-300 hover:-translate-y-0.5 hover:border-oat-dark hover:shadow-lift dark:border-night-600 dark:bg-night-800">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-ink-muted dark:text-[#8b9a8e]">
          {report.ticketNo}
        </p>
        <StatusPill status={report.status} />
      </div>

      <h3 className="cc-serif mt-3 text-[21px] leading-[1.12] text-ink dark:text-[#f2f5ea]">
        <Link to={`${baseHref}/${report.id}`} className="hover:text-forest-700 dark:hover:text-sage">
          {report.title}
        </Link>
      </h3>

      <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
        {report.description}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-ink-muted dark:text-[#8b9a8e]">
        <span className="font-semibold uppercase tracking-[0.08em] text-forest-700/80 dark:text-sage/80">
          {categoryLabel(report.category)}
        </span>
        <PriorityPill priority={report.priorityLabel} />
        {report.duplicateCount > 0 && <span>+{report.duplicateCount} linked</span>}
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 border-t border-oat/70 pt-3.5 text-[11px] text-ink-muted dark:border-night-600 dark:text-[#8b9a8e]">
        <span className="flex min-w-0 items-center gap-1.5">
          <MapPin size={12} className="shrink-0" />
          <span className="truncate">{report.address ?? report.cityName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <ThumbUp size={12} /> {report.voteCount}
          </span>
          <span>{relativeTime(report.createdAt)}</span>
          <ArrowUpRight
            size={13}
            className="text-oat-dark transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest-700 dark:text-night-600"
          />
        </span>
      </div>
    </article>
  );
}
