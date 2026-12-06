import type { HistoryItem } from "../types";
import { formatDate, statusLabel, statusStyle } from "../constants";
import { Check } from "./Icons";

export default function Timeline({ history }: { history: HistoryItem[] }) {
  if (!history.length) return <p className="text-sm text-ink-muted">No status changes recorded yet.</p>;
  return (
    <ol className="relative space-y-5 border-l border-oat pl-5 dark:border-night-600">
      {history.map((item, index) => (
        <li key={item.id} className="relative">
          <span
            className={`absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white dark:border-night-800 ${
              index === history.length - 1 ? "bg-forest-500 text-white" : "bg-oat dark:bg-night-600"
            }`}
          >
            {index === history.length - 1 && <Check size={10} />}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`cc-chip ${statusStyle[item.toStatus] ?? statusStyle.submitted}`}>{statusLabel(item.toStatus)}</span>
            <span className="text-xs text-ink-muted dark:text-[#8b9a8e]">{formatDate(item.createdAt)}</span>
          </div>
          {item.note && <p className="mt-1.5 text-sm text-ink-soft dark:text-[#a8b6ac]">{item.note}</p>}
          <p className="mt-0.5 text-xs text-ink-muted dark:text-[#8b9a8e]">by {item.actorName}</p>
        </li>
      ))}
    </ol>
  );
}
