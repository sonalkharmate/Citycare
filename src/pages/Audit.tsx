import { useEffect, useState } from "react";
import { get } from "../api";
import { formatDate } from "../constants";
import { PageHeader } from "../components/Layout";
import { AlertBox, Spinner } from "../components/ui";

interface Entry {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  ip: string;
  createdAt: string;
}

export default function Audit() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void get<{ entries: Entry[] }>("/api/super/audit")
      .then((data) => setEntries(data.entries))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        kicker="Accountability"
        title="Audit log"
        subtitle="Administrative actions recorded by the platform: assignments, status changes, role updates, merges and reviews."
      />

      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto">
          <table className="cc-table min-w-[940px]">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                    {formatDate(entry.createdAt)}
                  </td>
                  <td className="text-[12.5px] font-semibold text-ink dark:text-[#f2f5ea]">{entry.actorName}</td>
                  <td>
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-forest-700 dark:text-sage">
                      {entry.action}
                    </span>
                  </td>
                  <td className="text-[11.5px] text-ink-soft dark:text-[#a9b6ac]">
                    {entry.entityType}
                    {entry.entityId && (
                      <p className="truncate font-mono text-[10px] text-ink-muted dark:text-[#7d8c81]">{entry.entityId}</p>
                    )}
                  </td>
                  <td className="max-w-[280px] break-words text-[11.5px] text-ink-soft dark:text-[#a9b6ac]">
                    {entry.details}
                  </td>
                  <td className="font-mono text-[10.5px] text-ink-muted dark:text-[#7d8c81]">{entry.ip}</td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-ink-muted">
                    No audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
