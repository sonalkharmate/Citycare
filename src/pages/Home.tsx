import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import { useI18n } from "../i18n";
import type { PublicStats, Report } from "../types";
import CityMap from "../components/CityMap";
import { ArrowRight, ArrowUpRight, Check, Clock, MapPin, Quote, Shield, Users } from "../components/Icons";
import { SectionHeading } from "../components/ui";
import { categoryLabel, relativeTime } from "../constants";

export default function Home() {
  const { t } = useI18n();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [reports, setReports] = useState<Report[]>([]);

  useEffect(() => {
    void get<PublicStats>("/api/public/stats").then(setStats).catch(() => setStats(null));
    void get<{ reports: Report[] }>("/api/public/reports?limit=120")
      .then((data) => setReports(data.reports))
      .catch(() => setReports([]));
  }, []);

  const steps = [
    {
      n: "01",
      title: t("how.step1.title"),
      desc: t("how.step1.desc"),
      icon: MapPin,
      note: "Photo, video or voice · pin on the map",
    },
    {
      n: "02",
      title: t("how.step2.title"),
      desc: t("how.step2.desc"),
      icon: Clock,
      note: "Ticket number · department · officer",
    },
    {
      n: "03",
      title: t("how.step3.title"),
      desc: t("how.step3.desc"),
      icon: Check,
      note: "Evidence · feedback · reopening",
    },
  ];

  const ledger = reports.slice(0, 3);

  return (
    <div>
      {/* ---------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden border-b border-oat/60 bg-cream dark:border-night-700 dark:bg-night-900">
        <div
          className="pointer-events-none absolute -right-40 top-0 h-[520px] w-[520px] rounded-full bg-sage/10 blur-[90px] dark:bg-sage/5"
          aria-hidden="true"
        />
        <div className="mx-auto grid max-w-[1280px] items-center gap-8 px-5 pb-12 pt-8 sm:gap-12 sm:px-8 sm:pb-16 sm:pt-12 lg:grid-cols-[0.94fr_1.06fr] lg:gap-14 lg:pb-24 lg:pt-20">
          <div className="cc-rise">
            <p className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.24em] text-forest-700 dark:text-sage">
              <span className="h-px w-8 bg-brass" aria-hidden="true" />
              {t("hero.badge")}
            </p>
            <h1 className="cc-serif mt-5 text-[44px] leading-[0.98] tracking-[-0.025em] text-ink sm:mt-6 sm:text-[62px] lg:text-[76px] dark:text-[#f5f3ea]">
              {t("hero.title")}
            </h1>
            <p className="mt-4 max-w-[30rem] text-[15px] leading-relaxed text-ink-soft sm:mt-6 sm:text-[15.5px] dark:text-[#a9b6ac]">
              {t("hero.subtitle")}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-9">
              <Link to="/report" className="cc-btn-primary group !px-6 !py-3.5 text-[13.5px]">
                {t("hero.report")}
                <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link to="/map" className="cc-btn-secondary !px-6 !py-3.5 text-[13.5px]">
                <MapPin size={16} /> {t("hero.explore")}
              </Link>
            </div>
            <div className="mt-7 flex items-center gap-3 border-t border-oat/70 pt-4 text-[11.5px] text-ink-muted sm:mt-10 sm:pt-5 dark:border-night-600 dark:text-[#8b9a8e]">
              <Shield size={15} className="text-forest-600 dark:text-sage" />
              {t("hero.trust")}
            </div>
          </div>

          <div className="relative cc-rise" style={{ animationDelay: "120ms" }}>
            {/* Hero photo: Florence Woods on Pexels (free to use). Cropped to the hero frame. */}
            <div className="cc-photo group aspect-[4/3.4] border border-oat/70 shadow-lift ring-1 ring-brass/15 sm:aspect-[4/3.7] lg:aspect-[4/4.4] dark:border-night-600">
              <img
                src="/images/hero-city.jpg"
                alt="Mature trees arching over a quiet residential street in India in soft morning light, with parked vehicles and homes along the lane"
                loading="eager"
                className="object-[50%_36%] transition-transform duration-[1400ms] ease-out group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bottle-deep/60 via-bottle-deep/5 to-transparent" />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 sm:p-5">
                <p className="cc-serif max-w-[78%] rounded-full bg-bottle-deep/55 px-3 py-1.5 text-[12.5px] italic leading-snug text-[#f4f2e6] backdrop-blur-[2px] sm:text-[13px]">
                  A green residential lane, early on a weekday morning.
                </p>
              </div>
              <p className="absolute bottom-4 left-4 flex items-center gap-2 text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#f4f2e6]/85">
                <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage/70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-sage" />
                </span>
                {reports.length > 0 ? `${reports.length} public reports mapped` : "Live civic record"}
              </p>
            </div>

            <div className="absolute -bottom-7 right-4 w-[244px] rounded-[16px] border border-brass/50 bg-ivory px-5 py-4 shadow-lift sm:-right-6 sm:w-[278px] dark:bg-night-800">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-ink-muted dark:text-[#98a69b]">
                Resolved on CityCare
              </p>
              <div className="mt-2 flex items-end justify-between gap-3">
                <p className="cc-num text-[40px] leading-none text-forest-700 dark:text-sage">
                  {stats ? stats.resolved.toLocaleString("en-IN") : "—"}
                </p>
                <div className="border-l border-brass/30 pl-4 text-right">
                  <p className="text-[9.5px] uppercase tracking-[0.14em] text-ink-muted dark:text-[#98a69b]">Avg. closure</p>
                  <p className="cc-num text-[20px] leading-tight text-ink dark:text-[#f2f5ea]">
                    {stats?.avgResolutionDays ? `${stats.avgResolutionDays}d` : "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- Live city ledger */}
      <section className="relative overflow-hidden border-b border-brass/25 bg-bottle text-[#f1f0e6] dark:bg-[#0f2a22]">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-brass/50" aria-hidden="true" />
        <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/12 pb-8">
            <div className="max-w-xl">
              <p className="flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.24em] text-[#d9c79c]">
                <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage/70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-sage" />
                </span>
                Live city ledger
              </p>
              <h2 className="cc-serif mt-3 text-[30px] leading-[1.05] sm:text-[36px]">
                The city, measured honestly.
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[#dfe6d8]/70">
                Every figure below comes from the same public record citizens see — filed reports, closed work and the
                rate at which the city is keeping up.
              </p>
            </div>
            <Link
              to="/map"
              className="group inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-[12px] font-semibold text-[#f1f0e6] transition hover:border-white/60 hover:bg-white/10"
            >
              See it on the map
              <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-7 py-9 md:grid-cols-4">
            {[
              { label: t("stats.reported"), value: stats?.total, hint: "Filed by citizens" },
              { label: t("stats.resolved"), value: stats?.resolved, hint: "Closed with evidence" },
              { label: t("stats.pending"), value: stats?.pending, hint: "Open with departments" },
              {
                label: "Resolution rate",
                value: stats ? Math.round((stats.resolved / Math.max(1, stats.total)) * 100) : undefined,
                suffix: "%",
                hint: "Resolved of all reports",
              },
            ].map((item, index) => (
              <div key={item.label} className={`${index > 0 ? "md:border-l md:border-white/12 md:pl-8" : ""}`}>
                <p className="cc-num text-[36px] leading-none text-[#f7f4e9] sm:text-[42px]">
                  {item.value !== undefined ? item.value.toLocaleString("en-IN") : "—"}
                  {item.suffix && item.value !== undefined ? (
                    <span className="text-[22px] text-[#d9c79c]">{item.suffix}</span>
                  ) : null}
                </p>
                <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d9c79c]">{item.label}</p>
                <p className="mt-1 text-[11px] text-[#dfe6d8]/55">{item.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-8 border-t border-white/12 pt-8 lg:grid-cols-[1.5fr_0.5fr] lg:gap-12">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.22em] text-[#d9c79c]">
                Where the reports come from
              </p>
              <ul className="mt-4 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
                {(stats?.byCategory ?? []).map((row) => {
                  const max = Math.max(1, ...(stats?.byCategory ?? []).map((c) => c.count));
                  return (
                    <li key={row.category} className="min-w-0">
                      <div className="flex items-baseline justify-between gap-3 text-[11.5px]">
                        <span className="truncate text-[#dfe6d8]/80">{categoryLabel(row.category)}</span>
                        <span className="cc-num text-[12px] text-[#f7f4e9]">{row.count}</span>
                      </div>
                      <div className="mt-1.5 h-[2px] overflow-hidden rounded-full bg-white/12">
                        <div
                          className="h-full rounded-full bg-sage/70"
                          style={{ width: `${Math.round((row.count / max) * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:border-l lg:border-white/12 lg:pl-10">
              {[
                { label: "Avg. closure", value: stats?.avgResolutionDays ? `${stats.avgResolutionDays}d` : "—" },
                { label: "Cities live", value: stats?.cities },
                { label: "Citizens onboarded", value: stats?.citizens },
              ].map((item) => (
                <div key={item.label}>
                  <p className="cc-num text-[20px] leading-none text-[#f7f4e9]">
                    {typeof item.value === "number" ? item.value.toLocaleString("en-IN") : item.value ?? "—"}
                  </p>
                  <p className="mt-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#d9c79c]/80">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- Workflow */}
      <section id="how" className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading eyebrow="The civic workflow" title={t("how.title")} body={t("how.subtitle")} />
          <Link to="/how-it-works" className="cc-underline-link shrink-0">
            Read the full process <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className={`group relative ${
                  index > 0 ? "md:border-l md:border-oat/80 md:pl-10 dark:md:border-night-600" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="cc-num text-[15px] text-brass">{step.n}</span>
                  <Icon size={20} className="text-forest-700/70 transition group-hover:text-forest-700 dark:text-sage/70" />
                </div>
                <h3 className="cc-serif mt-6 text-[27px] leading-tight text-ink dark:text-[#f2f5ea]">{step.title}</h3>
                <p className="mt-3 text-[14px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{step.desc}</p>
                <p className="mt-5 border-t border-oat/70 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted dark:border-night-600 dark:text-[#8b9a8e]">
                  {step.note}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* -------------------------------------------------------- Live map */}
      <section className="border-y border-oat/70 bg-parchment/40 dark:border-night-700 dark:bg-night-800/40">
        <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14 lg:py-24">
          <div>
            <SectionHeading eyebrow="Live city view" title={t("map.title")} body={t("map.subtitle")} />
            <ul className="mt-8 space-y-3">
              {[
                { label: "Resolved", color: "#2e7d32" },
                { label: "In progress", color: "#b9762f" },
                { label: "Assigned", color: "#5f7f8f" },
                { label: "Submitted", color: "#8a8f7d" },
              ].map((item) => (
                <li key={item.label} className="flex items-center gap-3 text-[12.5px] text-ink-soft dark:text-[#a9b6ac]">
                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                  {item.label}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/map" className="cc-btn-primary group">
                {t("hero.explore")}
                <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <p className="text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                {reports.length} public reports mapped
              </p>
            </div>
          </div>
          <div className="overflow-hidden rounded-[24px] border border-oat/80 bg-ivory p-2 shadow-lift dark:border-night-600 dark:bg-night-800">
            <div className="overflow-hidden rounded-[18px]">
              <CityMap reports={reports} height="420px" baseHref="/issues" />
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- Story + roles */}
      <section className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-28">
        <div>
          <div className="cc-photo aspect-[4/3] border border-oat/70 dark:border-night-600">
            <img
              src="/images/community.jpg"
              alt="Citizens and a municipal worker inspecting a repaired footpath"
              decoding="async"
            />
          </div>
          <p className="mt-4 flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-muted dark:text-[#8b9a8e]">
            <Quote size={14} className="mt-0.5 shrink-0 text-brass" />
            Residents and the ward team reviewing a completed footpath rebuild in Pune.
          </p>
        </div>

        <div className="flex flex-col justify-center">
          <SectionHeading
            eyebrow="Who it is for"
            title="Built with citizens and departments, not around them"
          />
          <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            One shared record from the first photo to the final inspection. Citizens see progress, officers see their
            queue, and administrators see where the city needs attention.
          </p>

          <div className="mt-8 border-t border-oat/80 dark:border-night-600">
            {[
              { role: "Citizens", body: "Report with photo, video or voice, then follow every update.", icon: Users },
              { role: "Department officers", body: "A prioritised queue with evidence uploads.", icon: MapPin },
              { role: "City admins", body: "Assignment, departments and suspicious submissions.", icon: Shield },
              { role: "Super admins", body: "Multiple cities, roles, permissions and the audit trail.", icon: Check },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <div
                  key={row.role}
                  className="group flex items-center gap-4 border-b border-oat/80 py-4 dark:border-night-600"
                >
                  <Icon size={17} className="shrink-0 text-forest-700/70 dark:text-sage/70" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-ink dark:text-[#f2f5ea]">{row.role}</p>
                    <p className="text-[12.5px] text-ink-muted dark:text-[#94a396]">{row.body}</p>
                  </div>
                  <ArrowUpRight
                    size={15}
                    className="shrink-0 text-oat-dark transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest-700 dark:text-night-600"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- City ledger */}
      {ledger.length > 0 && (
        <section className="border-t border-oat/70 dark:border-night-700">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading eyebrow="From the ledger" title="What the city is working on" />
              <Link to="/community" className="cc-underline-link shrink-0">
                Open the community feed <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="mt-8 border-t border-oat/80 dark:border-night-600">
              {ledger.map((report) => (
                <Link
                  key={report.id}
                  to={`/issues/${report.id}`}
                  className="group grid grid-cols-[1fr_auto] items-center gap-4 border-b border-oat/80 py-5 transition hover:bg-ivory/60 sm:grid-cols-[140px_1fr_auto_auto] dark:border-night-600 dark:hover:bg-night-800/50"
                >
                  <span className="hidden text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-muted sm:block dark:text-[#8b9a8e]">
                    {report.ticketNo}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-ink group-hover:text-forest-700 dark:text-[#f2f5ea] dark:group-hover:text-sage">
                      {report.title}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                      {categoryLabel(report.category)} · {report.cityName} · {relativeTime(report.createdAt)}
                    </span>
                  </span>
                  <span className="hidden text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-muted sm:block dark:text-[#8b9a8e]">
                    {report.status.replace("_", " ")}
                  </span>
                  <ArrowUpRight
                    size={16}
                    className="text-oat-dark transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest-700 dark:text-night-600"
                  />
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- CTA */}
      <section className="mx-auto max-w-[1280px] px-5 pb-24 pt-16 sm:px-8">
        <div className="relative overflow-hidden rounded-[28px] bg-bottle px-7 py-12 text-[#f2f0e4] sm:px-12 sm:py-16">
          <div
            className="pointer-events-none absolute -right-10 -top-16 select-none font-display text-[220px] leading-none text-white/[0.04] sm:text-[300px]"
            aria-hidden="true"
          >
            CC
          </div>
          <div className="relative flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#d9c79c]">Two minutes to report</p>
              <h2 className="cc-serif mt-4 text-[34px] leading-[1.02] sm:text-[46px]">
                Spotted something that needs fixing?
              </h2>
              <p className="mt-4 text-[14.5px] leading-relaxed text-[#dfe6d8]/80">
                Your pin lands with the right department, and you can follow every update until it is closed.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/register" className="cc-btn bg-sage !px-6 !py-3 text-bottle-deep hover:bg-[#b7d46c]">
                Create an account
              </Link>
              <Link
                to="/login"
                className="cc-btn border border-white/30 !px-6 !py-3 text-[#f2f0e4] hover:border-white/60 hover:bg-white/10"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
