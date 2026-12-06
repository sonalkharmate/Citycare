import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";
import { useAuth } from "../auth";
import { CATEGORIES, categoryLabel } from "../constants";
import type { City, Report } from "../types";
import CityMap from "../components/CityMap";
import { AlertBox, Spinner } from "../components/ui";
import { Alert, Layers, MapPin, Search } from "../components/Icons";
import ReportCard from "../components/ReportCard";

const STATUS_FILTERS = ["", "submitted", "under_review", "assigned", "in_progress", "resolved", "reopened"];
const PRIORITIES = ["", "critical", "high", "medium", "low"];

export default function MapPage({ publicView = false }: { publicView?: boolean }) {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [heat, setHeat] = useState(false);
  const [scope, setScope] = useState<"city" | "nearby">("city");
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void get<{ cities: City[] }>("/api/public/cities")
      .then((data) => {
        setCities(data.cities);
        if (data.cities.length) setCityId((prev) => prev || data.cities[0].id);
      })
      .catch(() => setCities([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ limit: "500" });
    if (cityId) params.set("cityId", cityId);
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (scope === "nearby" && coords) {
      params.set("scope", "nearby");
      params.set("lat", String(coords[0]));
      params.set("lng", String(coords[1]));
      params.set("radius", "5000");
    }
    setLoading(true);
    void get<{ reports: Report[] }>(`/api/public/reports?${params.toString()}`)
      .then((data) => {
        setReports(data.reports);
        setError(null);
      })
      .catch((err) => setError(err.message ?? "Unable to load the map."))
      .finally(() => setLoading(false));
  }, [cityId, category, status, priority, scope, coords]);

  const activeCity = useMemo(() => cities.find((c) => c.id === cityId), [cities, cityId]);
  const center: [number, number] = coords ?? (activeCity ? [activeCity.centerLat, activeCity.centerLng] : [18.5204, 73.8567]);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("This browser does not support geolocation.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords([position.coords.latitude, position.coords.longitude]);
        setScope("nearby");
      },
      () => setError("Location permission was denied. You can still browse city-wide issues."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const hrefBase = publicView && !user ? "/issues" : "/reports";
  const highPriority = reports.filter((r) => r.priorityLabel === "critical" || r.priorityLabel === "high").length;

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-oat/80 pb-7 dark:border-night-600">
        <div>
          <p className="cc-kicker">Interactive map · live data</p>
          <h1 className="cc-serif mt-2 text-[36px] leading-none text-ink sm:text-[46px] dark:text-[#f2f5ea]">
            Civic issues across the city
          </h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            Every marker is a real report from the CityCare database. Filter by category, status and priority, or view
            hotspot density.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={useMyLocation} className="cc-btn-secondary">
            <MapPin size={15} /> Issues near me
          </button>
          <button
            onClick={() => setHeat((v) => !v)}
            className={heat ? "cc-btn-primary" : "cc-btn-secondary"}
            aria-pressed={heat}
          >
            <Layers size={15} /> Hotspots
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-3 border-b border-oat/80 pb-6 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] dark:border-night-600">
        {[
          {
            id: "city",
            label: "City",
            value: cityId,
            set: setCityId,
            options: [{ value: "", label: "All cities" }, ...cities.map((c) => ({ value: c.id, label: `${c.name}, ${c.state}` }))],
          },
          {
            id: "category",
            label: "Category",
            value: category,
            set: setCategory,
            options: [{ value: "", label: "All categories" }, ...CATEGORIES.map((c) => ({ value: c.key, label: c.label }))],
          },
          {
            id: "status",
            label: "Status",
            value: status,
            set: setStatus,
            options: [
              { value: "", label: "Any status" },
              ...STATUS_FILTERS.filter(Boolean).map((s) => ({ value: s, label: s.replace("_", " ") })),
            ],
          },
          {
            id: "priority",
            label: "Priority",
            value: priority,
            set: setPriority,
            options: [{ value: "", label: "Any priority" }, ...PRIORITIES.filter(Boolean).map((p) => ({ value: p, label: p }))],
          },
        ].map((field) => (
          <div key={field.id}>
            <label className="cc-label" htmlFor={field.id}>
              {field.label}
            </label>
            <select id={field.id} className="cc-input" value={field.value} onChange={(e) => field.set(e.target.value)}>
              {field.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div className="flex items-end">
          <div className="inline-flex overflow-hidden rounded-full border border-oat dark:border-night-600">
            {(["city", "nearby"] as const).map((option) => (
              <button
                key={option}
                onClick={() => {
                  if (option === "city") {
                    setScope("city");
                    setCoords(null);
                  } else {
                    setScope("nearby");
                  }
                }}
                className={`px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition ${
                  scope === option
                    ? "bg-bottle text-[#f2f0e4]"
                    : "bg-transparent text-ink-soft hover:bg-parchment dark:text-[#a9b6ac] dark:hover:bg-night-700"
                }`}
              >
                {option === "city" ? "City-wide" : "Nearby"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div>
          <div className="overflow-hidden rounded-[22px] border border-oat/80 bg-ivory p-1.5 shadow-card dark:border-night-600 dark:bg-night-800">
            <div className="overflow-hidden rounded-[17px]">
              <CityMap
                reports={reports}
                center={center}
                zoom={scope === "nearby" ? 14 : (activeCity?.defaultZoom ?? 12)}
                heat={heat}
                height="560px"
                baseHref={hrefBase}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-ink-muted dark:text-[#8b9a8e]">
            <span className="inline-flex items-center gap-1.5">
              <Search size={12} /> {reports.length} issues shown
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Alert size={12} /> {highPriority} high or critical
            </span>
            <span>Data © OpenStreetMap contributors</span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline justify-between border-b border-oat/80 pb-3 dark:border-night-600">
            <h2 className="cc-serif text-[22px] text-ink dark:text-[#f2f5ea]">Public issues</h2>
            {heat && <span className="cc-kicker">Hotspot view on</span>}
          </div>
          <div className="max-h-[540px] overflow-y-auto">
            {loading ? (
              <Spinner label="Loading reports…" />
            ) : reports.length === 0 ? (
              <p className="py-8 text-sm text-ink-muted dark:text-[#8b9a8e]">No reports match these filters yet.</p>
            ) : (
              <ul>
                {reports.slice(0, 25).map((report) => (
                  <li key={report.id}>
                    <Link
                      to={`${hrefBase}/${report.id}`}
                      className="group block border-b border-oat/60 py-3.5 transition hover:bg-ivory/60 dark:border-night-600 dark:hover:bg-night-800/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[13.5px] font-semibold leading-snug text-ink group-hover:text-forest-700 dark:text-[#f2f5ea] dark:group-hover:text-sage">
                          {report.title}
                        </p>
                        <span className="shrink-0 text-[9.5px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                          {report.priorityLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
                        {categoryLabel(report.category)} · {report.address ?? report.cityName}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {!loading && reports.length > 0 && (
        <div className="mt-16">
          <div className="flex items-end justify-between gap-4">
            <h2 className="cc-serif text-[30px] text-ink dark:text-[#f2f5ea]">Recently reported</h2>
            <Link to="/community" className="cc-underline-link text-[12px]">
              Community feed
            </Link>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reports.slice(0, 6).map((report) => (
              <ReportCard key={report.id} report={report} baseHref={hrefBase} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
