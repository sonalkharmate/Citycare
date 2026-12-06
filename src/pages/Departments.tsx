import { useEffect, useState } from "react";
import { ApiError, get, patch, post } from "../api";
import { useAuth } from "../auth";
import { CATEGORIES, categoryLabel } from "../constants";
import type { City, Department } from "../types";
import { PageHeader } from "../components/Layout";
import { AlertBox, Spinner } from "../components/ui";
import { Plus } from "../components/Icons";

export default function Departments() {
  const { user } = useAuth();
  const isSuper = user?.role === "super_admin";
  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", category: "roads_potholes", headName: "", contactEmail: "", cityId: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSuper) return;
    void get<{ cities: City[] }>("/api/public/cities")
      .then((data) => {
        setCities(data.cities);
        setForm((prev) => ({ ...prev, cityId: prev.cityId || data.cities[0]?.id || "" }));
      })
      .catch(() => {});
  }, [isSuper]);

  const load = () => {
    setLoading(true);
    void get<{ departments: Department[] }>("/api/admin/departments")
      .then((data) => setDepartments(data.departments))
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
      await post("/api/admin/departments", form);
      setNotice(`${form.name} created. You can now assign officers to it.`);
      setForm({ name: "", category: "roads_potholes", headName: "", contactEmail: "", cityId: form.cityId });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to create the department.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (dept: Department) => {
    try {
      await patch(`/api/admin/departments/${dept.id}`, { isActive: !dept.isActive });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update the department.");
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Administration"
        title="Departments"
        subtitle="Departments receive reports by category. Officers must belong to a department to be assigned work."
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

      <div className="grid gap-10 lg:grid-cols-[360px_1fr]">
        <form onSubmit={create} className="h-fit rounded-[20px] border border-oat/80 bg-ivory p-6 lg:sticky lg:top-24 dark:border-night-600 dark:bg-night-800">
          <p className="cc-kicker">New department</p>
          <h2 className="cc-serif mt-2 text-[26px] text-ink dark:text-[#f2f5ea]">Create a department</h2>

          <div className="mt-5 space-y-3.5">
            {isSuper && (
              <div>
                <label className="cc-label" htmlFor="city">
                  City
                </label>
                <select id="city" className="cc-input" value={form.cityId} onChange={(e) => setForm({ ...form, cityId: e.target.value })} required>
                  {cities.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.state}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="cc-label" htmlFor="name">
                Department name
              </label>
              <input id="name" className="cc-input" required minLength={3} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Parks and Gardens" />
            </div>
            <div>
              <label className="cc-label" htmlFor="category">
                Primary category
              </label>
              <select id="category" className="cc-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cc-label" htmlFor="head">
                Head of department
              </label>
              <input id="head" className="cc-input" value={form.headName} onChange={(e) => setForm({ ...form, headName: e.target.value })} placeholder="Officer name" />
            </div>
            <div>
              <label className="cc-label" htmlFor="email">
                Contact email
              </label>
              <input id="email" type="email" className="cc-input" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} placeholder="department@city.gov.in" />
            </div>
          </div>

          <button type="submit" disabled={busy} className="cc-btn-primary mt-5 w-full">
            <Plus size={15} /> {busy ? "Creating…" : "Create department"}
          </button>
        </form>

        <div className="min-w-0">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">All departments</h2>
            <span className="text-[10.5px] uppercase tracking-[0.14em] text-ink-muted dark:text-[#8b9a8e]">
              {departments.length} configured
            </span>
          </div>

          {loading ? (
            <Spinner />
          ) : (
            <div className="overflow-x-auto border-t border-oat/80 dark:border-night-600">
              <table className="cc-table min-w-[680px]">
                <thead>
                  <tr>
                    <th>Department</th>
                    <th>Category</th>
                    <th>Head</th>
                    <th>Open</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {departments.map((dept) => (
                    <tr key={dept.id}>
                      <td className="text-[13.5px] font-semibold text-ink dark:text-[#f2f5ea]">{dept.name}</td>
                      <td className="text-[12px] text-ink-soft dark:text-[#a9b6ac]">{categoryLabel(dept.category)}</td>
                      <td className="text-[12px] text-ink-soft dark:text-[#a9b6ac]">{dept.headName ?? "—"}</td>
                      <td className="cc-num text-[15px] text-ink dark:text-[#f2f5ea]">{dept.openReports ?? 0}</td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                          <span className={`h-1.5 w-1.5 rounded-full ${dept.isActive ? "bg-forest-500" : "bg-ink-muted/60"}`} />
                          <span className={dept.isActive ? "text-forest-700 dark:text-sage" : "text-ink-muted"}>
                            {dept.isActive ? "Active" : "Inactive"}
                          </span>
                        </span>
                      </td>
                      <td className="text-right">
                        <button onClick={() => void toggle(dept)} className="cc-btn-ghost !px-2 !py-1 !text-[11px]">
                          {dept.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {departments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-ink-muted">
                        No departments yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
