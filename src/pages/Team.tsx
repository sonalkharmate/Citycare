import { useEffect, useState } from "react";
import { ApiError, get, patch } from "../api";
import { useAuth } from "../auth";
import { ROLE_LABELS } from "../constants";
import type { AdminUser, City, Department } from "../types";
import { PageHeader } from "../components/Layout";
import { AlertBox, Spinner } from "../components/ui";
import { Search } from "../components/Icons";

export default function Team() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [role, setRole] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isSuper = user?.role === "super_admin";

  const load = () => {
    const params = new URLSearchParams();
    if (role) params.set("role", role);
    if (query) params.set("q", query);
    setLoading(true);
    void get<{ users: AdminUser[] }>(`/api/admin/users?${params.toString()}`)
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [role, query]);
  useEffect(() => {
    void get<{ departments: Department[] }>("/api/admin/departments")
      .then((d) => setDepartments(d.departments))
      .catch(() => {});
    if (isSuper) {
      void get<{ cities: City[] }>("/api/public/cities")
        .then((d) => setCities(d.cities))
        .catch(() => {});
    }
  }, [isSuper]);

  const changeRole = async (target: AdminUser, role: string) => {
    const body: Record<string, unknown> = { role };
    if (role === "officer" && !target.departmentId) {
      const dept = departments.find((d) => d.cityId === target.cityId) ?? departments[0];
      if (!dept) {
        setError("Create a department in this user's city before assigning the officer role.");
        return;
      }
      body.departmentId = dept.id;
      body.cityId = dept.cityId;
    }
    await update(target, body);
  };

  const changeDepartment = async (target: AdminUser, departmentId: string) => {
    const dept = departments.find((d) => d.id === departmentId);
    await update(target, { departmentId, cityId: dept?.cityId ?? target.cityId });
  };

  const changeCity = async (target: AdminUser, cityId: string) => {
    const dept = departments.find((d) => d.cityId === cityId);
    if (target.role === "officer" && !dept) {
      setError("Create a department in that city before moving an officer there.");
      return;
    }
    await update(target, { cityId, departmentId: target.role === "officer" ? dept?.id : null });
  };

  const update = async (target: AdminUser, patchBody: Record<string, unknown>) => {
    setError(null);
    setNotice(null);
    try {
      await patch(`/api/admin/users/${target.id}`, patchBody);
      setNotice(`${target.fullName} updated.`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update this user.");
    }
  };

  const counts = {
    citizen: users.filter((u) => u.role === "citizen").length,
    officer: users.filter((u) => u.role === "officer").length,
    admin: users.filter((u) => u.role === "admin" || u.role === "super_admin").length,
  };

  return (
    <div>
      <PageHeader
        kicker="People"
        title="Team and roles"
        subtitle={
          isSuper
            ? "Manage every account on the platform: roles, city and department scope, and access."
            : "Manage citizens and officers in your city. Administrator roles can only be changed by a super admin."
        }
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

      <div className="flex flex-wrap items-end gap-3 border-b border-oat/80 pb-5 dark:border-night-600">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            className="cc-input !w-64 !pl-9"
            placeholder="Search name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <select className="cc-input !w-52" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter role">
          <option value="">All roles</option>
          <option value="citizen">Citizens</option>
          <option value="officer">Department officers</option>
          <option value="admin">City admins</option>
          {isSuper && <option value="super_admin">Super admins</option>}
        </select>
        <div className="ml-auto flex items-center gap-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
          <span>{counts.citizen} citizens</span>
          <span>{counts.officer} officers</span>
          <span>{counts.admin} admins</span>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto">
          <table className="cc-table min-w-[920px]">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Department</th>
                <th>City</th>
                <th>Last login</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((item) => {
                const locked = item.id === user?.id || (!isSuper && !["citizen", "officer"].includes(item.role));
                return (
                  <tr key={item.id} className={locked ? "opacity-70" : ""}>
                    <td>
                      <p className="text-[13px] font-semibold text-ink dark:text-[#f2f5ea]">{item.fullName}</p>
                      <p className="text-[11px] text-ink-muted dark:text-[#8b9a8e]">{item.email}</p>
                    </td>
                    <td>
                      <select
                        className="cc-input !w-44 !py-1.5 !text-[11.5px]"
                        value={item.role}
                        disabled={locked}
                        onChange={(e) => void changeRole(item, e.target.value)}
                        aria-label={`Role for ${item.fullName}`}
                      >
                        {Object.entries(ROLE_LABELS).map(([value, label]) => (
                          <option key={value} value={value} disabled={!isSuper && value !== "citizen" && value !== "officer"}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {item.role === "officer" ? (
                        <select
                          className="cc-input !w-48 !py-1.5 !text-[11.5px]"
                          value={item.departmentId ?? ""}
                          disabled={locked}
                          onChange={(e) => void changeDepartment(item, e.target.value)}
                          aria-label={`Department for ${item.fullName}`}
                        >
                          <option value="">Select department</option>
                          {departments
                            .filter((dept) => !item.cityId || dept.cityId === item.cityId)
                            .map((dept) => (
                              <option key={dept.id} value={dept.id}>
                                {dept.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="text-[11.5px] text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="text-[11.5px]">
                      {isSuper ? (
                        <select
                          className="cc-input !w-36 !py-1.5 !text-[11.5px]"
                          value={item.cityId ?? ""}
                          disabled={locked}
                          onChange={(e) => void changeCity(item, e.target.value)}
                          aria-label={`City for ${item.fullName}`}
                        >
                          <option value="">All cities</option>
                          {cities.map((city) => (
                            <option key={city.id} value={city.id}>
                              {city.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-ink-soft dark:text-[#a9b6ac]">{item.cityName ?? "All cities"}</span>
                      )}
                    </td>
                    <td className="text-[11.5px] text-ink-soft dark:text-[#a9b6ac]">
                      {item.lastLoginAt ? new Date(item.lastLoginAt).toLocaleDateString("en-IN") : "Never"}
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                        <span className={`h-1.5 w-1.5 rounded-full ${item.isActive ? "bg-forest-500" : "bg-clay"}`} />
                        <span className={item.isActive ? "text-forest-700 dark:text-sage" : "text-[#8a2c20] dark:text-[#f0b3a8]"}>
                          {item.isActive ? "Active" : "Disabled"}
                        </span>
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => void update(item, { isActive: !item.isActive })}
                        disabled={locked}
                        className="cc-btn-ghost !px-2 !py-1 !text-[11px]"
                      >
                        {item.isActive ? "Disable" : "Enable"}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-ink-muted">
                    No users match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-[11.5px] text-ink-muted dark:text-[#8b9a8e]">
        Role changes are written to the audit log. Disabling an account immediately revokes its active sessions.
      </p>
    </div>
  );
}
