import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { ApiError, patch, post } from "../api";
import { ROLE_LABELS } from "../constants";
import { LANGUAGES, useI18n } from "../i18n";
import { AlertBox, Metric, Spinner } from "../components/ui";
import { PageHeader } from "../components/Layout";

export default function Profile() {
  const { user, profile, refresh } = useAuth();
  const { setLang } = useI18n();
  const [form, setForm] = useState({ fullName: "", phone: "", preferredLanguage: "en" });
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        fullName: user.fullName,
        phone: profile?.phone ?? "",
        preferredLanguage: profile?.preferredLanguage ?? user.preferredLanguage ?? "en",
      });
    }
  }, [user, profile]);

  if (!user) return <Spinner />;

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await patch("/api/auth/profile", form);
      setLang(form.preferredLanguage as (typeof LANGUAGES)[number]["code"]);
      await refresh();
      setMessage("Profile updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await post("/api/auth/password", passwords);
      setMessage("Password changed. All other signed-in devices were signed out.");
      setPasswords({ currentPassword: "", newPassword: "" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to change your password.");
    } finally {
      setBusy(false);
    }
  };

  const initials = user.fullName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        kicker="Account"
        title="Profile and settings"
        subtitle="Update your account details, language preference and password."
      />

      {message && (
        <div className="mb-4">
          <AlertBox tone="success">{message}</AlertBox>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <AlertBox tone="error">{error}</AlertBox>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-5 border-b border-oat/80 pb-6 dark:border-night-600">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-bottle text-[17px] font-bold tracking-wide text-[#f2f0e4]">
          {initials}
        </span>
        <div className="min-w-0">
          <h2 className="cc-serif text-[28px] leading-tight text-ink dark:text-[#f2f5ea]">{user.fullName}</h2>
          <p className="text-[13px] text-ink-soft dark:text-[#a9b6ac]">{user.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
            <span className="text-forest-700 dark:text-sage">{ROLE_LABELS[user.role]}</span>
            {profile?.cityName && <span>· {profile.cityName}</span>}
            {profile?.departmentName && <span>· {profile.departmentName}</span>}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-x-6">
        <Metric label="Reports filed" value={profile?.reportCount ?? 0} />
        <Metric label="Resolved" value={profile?.resolvedCount ?? 0} accent />
        <Metric label="Unread" value={profile?.unreadNotifications ?? 0} />
      </div>

      <form onSubmit={saveProfile} className="mt-10">
        <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Personal details</h2>
        <div className="mt-4 grid gap-4 border-t border-oat/80 pt-5 sm:grid-cols-2 dark:border-night-600">
          <div>
            <label className="cc-label" htmlFor="fullName">
              Full name
            </label>
            <input
              id="fullName"
              className="cc-input"
              required
              minLength={2}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>
          <div>
            <label className="cc-label" htmlFor="phone">
              Phone number
            </label>
            <input
              id="phone"
              className="cc-input"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </div>
          <div>
            <label className="cc-label" htmlFor="email">
              Email (fixed)
            </label>
            <input id="email" className="cc-input opacity-70" value={user.email} readOnly disabled />
          </div>
          <div>
            <label className="cc-label" htmlFor="language">
              Interface language
            </label>
            <select
              id="language"
              className="cc-input"
              value={form.preferredLanguage}
              onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" disabled={saving} className="cc-btn-primary mt-5">
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>

      <form onSubmit={changePassword} className="mt-12">
        <h2 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Change password</h2>
        <p className="mt-1 text-[12.5px] text-ink-soft dark:text-[#a9b6ac]">
          Changing your password signs out every other active session for security.
        </p>
        <div className="mt-4 grid gap-4 border-t border-oat/80 pt-5 sm:grid-cols-2 dark:border-night-600">
          <div>
            <label className="cc-label" htmlFor="current">
              Current password
            </label>
            <input
              id="current"
              type="password"
              className="cc-input"
              required
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="cc-label" htmlFor="new">
              New password
            </label>
            <input
              id="new"
              type="password"
              className="cc-input"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwords.newPassword}
              onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
            />
          </div>
        </div>
        <button type="submit" disabled={busy} className="cc-btn-secondary mt-5">
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>

      <div className="mt-12 rounded-[18px] border border-brass/40 bg-parchment/40 p-6 dark:border-night-600 dark:bg-night-800/50">
        <p className="cc-kicker">Privacy</p>
        <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
          Your email and phone number are never shown on public reports. Exact coordinates are shared with the handling
          department; public reports display the landmark you provide. Reports you mark private are visible only to you
          and municipal authorities.
        </p>
      </div>
    </div>
  );
}
