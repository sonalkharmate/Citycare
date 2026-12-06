import { useEffect, useState } from "react";
import { get } from "../api";
import type { AiCapabilities as Capabilities } from "../types";
import { PageHeader } from "../components/Layout";
import { AlertBox, Spinner } from "../components/ui";
import { Alert, Check, Shield } from "../components/Icons";

export default function AiCapabilities() {
  const [data, setData] = useState<Capabilities | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void get<Capabilities>("/api/ai/capabilities")
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        kicker="Safeguards"
        title="AI assistance and safeguards"
        subtitle="CityCare only ships AI features that produce reviewable output. This page reflects what is actually running on this deployment."
      />

      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      {!data ? (
        <Spinner />
      ) : (
        <div className="space-y-12">
          <section>
            <div className="rounded-[14px] border border-brass/40 bg-parchment/40 px-4 py-3 dark:border-night-600 dark:bg-night-800/60">
              <p className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-forest-700 dark:text-sage">
                Analysis engine
                <span className="cc-chip-quiet normal-case tracking-normal">{data.provider.mode}</span>
                <span className="cc-num text-[11px] font-normal normal-case tracking-normal text-ink-muted dark:text-[#8b9a8e]">
                  {data.provider.id}
                </span>
              </p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                {data.provider.note}
              </p>
            </div>
          </section>

          <section>
            <div className="flex items-baseline justify-between border-b border-oat/80 pb-3 dark:border-night-600">
              <h2 className="cc-serif text-[26px] text-ink dark:text-[#f2f5ea]">Live on this deployment</h2>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-forest-700 dark:text-sage">
                {data.live.length} running
              </span>
            </div>
            <ul>
              {data.live.map((item) => (
                <li key={item.key} className="grid gap-1.5 border-b border-oat/70 py-5 sm:grid-cols-[240px_1fr] sm:gap-6 dark:border-night-600">
                  <p className="flex items-start gap-2 text-[13.5px] font-semibold text-ink dark:text-[#f2f5ea]">
                    <Check size={15} className="mt-0.5 shrink-0 text-forest-600 dark:text-sage" />
                    {item.label}
                  </p>
                  <p className="text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{item.method}</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <div className="flex items-baseline justify-between border-b border-oat/80 pb-3 dark:border-night-600">
              <h2 className="cc-serif text-[26px] text-ink dark:text-[#f2f5ea]">Not configured</h2>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-brass">
                {data.unavailable.length} disabled
              </span>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
              These features need an external model endpoint and API key. They are intentionally disabled rather than faked.
            </p>
            <ul className="mt-2">
              {data.unavailable.map((item) => (
                <li key={item.key} className="grid gap-1.5 border-b border-oat/70 py-5 sm:grid-cols-[240px_1fr] sm:gap-6 dark:border-night-600">
                  <div>
                    <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink dark:text-[#f2f5ea]">
                      <Alert size={14} className="shrink-0 text-brass" />
                      {item.label}
                    </p>
                    <p className="mt-0.5 pl-5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-ink-muted dark:text-[#8b9a8e]">
                      {item.status.replace("_", " ")}
                    </p>
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{item.reason}</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <div className="flex items-center gap-2 border-b border-oat/80 pb-3 dark:border-night-600">
              <Shield size={17} className="text-forest-700 dark:text-sage" />
              <h2 className="cc-serif text-[26px] text-ink dark:text-[#f2f5ea]">Safeguards in force</h2>
            </div>
            <ul className="mt-4 space-y-3">
              {data.safeguards.map((line) => (
                <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
                  <Check size={15} className="mt-0.5 shrink-0 text-forest-600 dark:text-sage" />
                  {line}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[18px] border border-brass/40 bg-parchment/40 p-6 dark:border-night-600 dark:bg-night-800/50">
            <p className="cc-kicker">Extending later</p>
            <p className="cc-serif mt-2 text-[22px] text-ink dark:text-[#f2f5ea]">Adding a vision or speech model</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
              Implement a server-side endpoint that calls the provider with a secret API key (never exposed to the
              browser), store the result in the <code className="font-mono text-[11.5px]">ai_analysis</code> table with a
              source label, and surface it as a reviewable suggestion. Until that exists, the platform reports these
              capabilities as unavailable.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
