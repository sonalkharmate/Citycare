import { useEffect, useState } from "react";
import { ApiError, get, patch, post } from "../api";
import { PageHeader } from "../components/Layout";
import { AlertBox, Metric, Spinner } from "../components/ui";
import { Plus } from "../components/Icons";

interface CityRow {
  id: string;
  name: string;
  state: string;
  slug: string;
  centerLat: number;
  centerLng: number;
  isActive: boolean;
  reportCount: number;
  userCount: number;
}

export default function Cities() {
  const [cities, setCities] = useState<CityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", state: "", centerLat: "18.5204", centerLng: "73.8567" });
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    void get<{ cities: CityRow[] }>("/api/super/cities")
      .then((data) => setCities(data.cities))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await post<{ id: string; slug: string }>("/api/super/cities", {
        name: form.name,
        state: form.state,
        centerLat: Number(form.centerLat),
        centerLng: Number(form.centerLng),
      });
      setNotice(`${form.name} created with 7 starter departments (slug: ${result.slug}).`);
      setForm({ name: "", state: "", centerLat: "18.5204", centerLng: "73.8567" });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to create the city.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (city: CityRow) => {
    try {
      await patch(`/api/super/cities/${city.id}`, { isActive: !city.isActive });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update the city.");
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Platform"
        title="Cities"
        subtitle="Each city has its own departments, officers, administrators and map centre."
      />

      {notice && (
        <div className="mb-4">
          <AlertBox tone="success">{notice}</AlertBox>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      <div className="mb-10 grid grid-cols-3 gap-x-6">
        <Metric label="Cities" value={cities.length} />
        <Metric label="Open cities" value={cities.filter((c) => c.isActive).length} accent />
        <Metric label="Mapped reports" value={cities.reduce((sum, c) => sum + c.reportCount, 0)} />
      </div>

      <div className="grid gap-10 lg:grid-cols-[360px_1fr]">
        <form
          onSubmit={create}
          className="h-fit rounded-[20px] border border-oat/80 bg-ivory p-6 lg:sticky lg:top-24 dark:border-night-600 dark:bg-night-800"
        >
          <p className="cc-kicker">New city</p>
          <h2 className="cc-serif mt-2 text-[26px] text-ink dark:text-[#f2f5ea]">Add a city</h2>
          <div className="mt-5 space-y-3.5">
            <div>
              <label className="cc-label" htmlFor="cityName">
                City name
              </label>
              <input id="cityName" className="cc-input" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Indore" />
            </div>
            <div>
              <label className="cc-label" htmlFor="state">
                State
              </label>
              <input id="state" className="cc-input" required minLength={2} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Madhya Pradesh" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cc-label" htmlFor="lat">
                  Centre lat
                </label>
                <input id="lat" className="cc-input" required value={form.centerLat} onChange={(e) => setForm({ ...form, centerLat: e.target.value })} />
              </div>
              <div>
                <label className="cc-label" htmlFor="lng">
                  Centre lng
                </label>
                <input id="lng" className="cc-input" required value={form.centerLng} onChange={(e) => setForm({ ...form, centerLng: e.target.value })} />
              </div>
            </div>
          </div>
          <button type="submit" disabled={busy} className="cc-btn-primary mt-5 w-full">
            <Plus size={15} /> {busy ? "Creating…" : "Create city"}
          </button>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-muted dark:text-[#8b9a8e]">
            New cities start with standard departments (roads, sanitation, water, drainage, lighting, pollution, general
            works).
          </p>
        </form>

        <div className="min-w-0">
          <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Operating cities</h2>
          {loading ? (
            <Spinner />
          ) : (
            <div className="mt-3 overflow-x-auto border-t border-oat/80 dark:border-night-600">
              <table className="cc-table min-w-[680px]">
                <thead>
                  <tr>
                    <th>City</th>
                    <th>Coordinates</th>
                    <th>Reports</th>
                    <th>Users</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cities.map((city) => (
                    <tr key={city.id}>
                      <td>
                        <p className="cc-serif text-[19px] leading-tight text-ink dark:text-[#f2f5ea]">{city.name}</p>
                        <p className="text-[10.5px] uppercase tracking-[0.1em] text-ink-muted dark:text-[#8b9a8e]">
                          {city.state} · /{city.slug}
                        </p>
                      </td>
                      <td className="font-mono text-[11px] text-ink-soft dark:text-[#a9b6ac]">
                        {city.centerLat.toFixed(4)}, {city.centerLng.toFixed(4)}
                      </td>
                      <td className="cc-num text-[15px] text-ink dark:text-[#f2f5ea]">{city.reportCount}</td>
                      <td className="cc-num text-[15px] text-ink dark:text-[#f2f5ea]">{city.userCount}</td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                          <span className={`h-1.5 w-1.5 rounded-full ${city.isActive ? "bg-forest-500" : "bg-ink-muted/60"}`} />
                          <span className={city.isActive ? "text-forest-700 dark:text-sage" : "text-ink-muted"}>
                            {city.isActive ? "Active" : "Inactive"}
                          </span>
                        </span>
                      </td>
                      <td className="text-right">
                        <button onClick={() => void toggle(city)} className="cc-btn-ghost !px-2 !py-1 !text-[11px]">
                          {city.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
