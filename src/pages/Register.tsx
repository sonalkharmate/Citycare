import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { ApiError, get } from "../api";
import { AlertBox, Logo } from "../components/ui";
import { ArrowRight, Check } from "../components/Icons";
import { LANGUAGES, useI18n } from "../i18n";
import type { City } from "../types";

export default function Register() {
  const { register } = useAuth();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const [cities, setCities] = useState<City[]>([]);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    cityId: "",
    preferredLanguage: lang,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void get<{ cities: City[] }>("/api/public/cities")
      .then((data) => {
        setCities(data.cities);
        if (data.cities.length) setForm((prev) => ({ ...prev, cityId: prev.cityId || data.cities[0].id }));
      })
      .catch(() => setCities([]));
  }, []);

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters and include a number.");
      return;
    }
    setBusy(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        cityId: form.cityId || undefined,
        preferredLanguage: form.preferredLanguage,
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to create your account right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-72px)] lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-bottle lg:block">
        <img
          src="/images/community.jpg"
          alt="Citizens and a municipal worker inspecting a repaired footpath"
          className="h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bottle-deep via-bottle-deep/50 to-bottle-deep/20" />
        <div className="absolute inset-0 flex flex-col justify-between p-10 xl:p-14">
          <Logo light />
          <div className="max-w-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#d9c79c]">Join the record</p>
            <p className="cc-serif mt-5 text-[38px] leading-[1.06] text-[#f7f4e9] xl:text-[44px]">
              A better city starts with a report that is actually tracked.
            </p>
            <ul className="mt-7 space-y-3 text-[13px] text-[#e2e8da]/80">
              {["Report with photo, video or voice", "Follow every status change", "Your exact location stays with the department"].map(
                (line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#d9c79c]" />
                    {line}
                  </li>
                ),
              )}
            </ul>
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d9c79c]">Together for better cities</p>
        </div>
      </aside>

      <div className="flex items-center justify-center px-5 py-14 sm:px-10">
        <div className="w-full max-w-[480px]">
          <div className="lg:hidden">
            <Logo />
          </div>
          <p className="cc-kicker mt-8 lg:mt-0">Citizen registration</p>
          <h1 className="cc-serif mt-3 text-[36px] leading-none text-ink dark:text-[#f2f5ea]">Create your account.</h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            Reporting is free. You only need an email address and a password. Officer and administrator accounts are
            provisioned by your city admin.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            {error && <AlertBox tone="error">{error}</AlertBox>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cc-label" htmlFor="fullName">
                  Full name
                </label>
                <input id="fullName" required className="cc-input" value={form.fullName} onChange={update("fullName")} placeholder="Your name" />
              </div>
              <div>
                <label className="cc-label" htmlFor="phone">
                  Phone <span className="text-ink-muted/70">— optional</span>
                </label>
                <input id="phone" className="cc-input" value={form.phone} onChange={update("phone")} placeholder="+91 98765 43210" />
              </div>
            </div>
            <div>
              <label className="cc-label" htmlFor="email">
                Email address
              </label>
              <input id="email" type="email" required className="cc-input" value={form.email} onChange={update("email")} placeholder="you@example.com" />
            </div>
            <div>
              <label className="cc-label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={8}
                className="cc-input"
                value={form.password}
                onChange={update("password")}
                placeholder="At least 8 characters with a number"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cc-label" htmlFor="city">
                  City
                </label>
                <select id="city" className="cc-input" value={form.cityId} onChange={update("cityId")}>
                  {cities.length === 0 && <option value="">Loading cities…</option>}
                  {cities.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.state}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cc-label" htmlFor="language">
                  Preferred language
                </label>
                <select id="language" className="cc-input" value={form.preferredLanguage} onChange={update("preferredLanguage")}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" disabled={busy} className="cc-btn-primary group w-full !py-3">
              {busy ? "Creating account…" : "Create account"}
              <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" />
            </button>
          </form>

          <p className="mt-5 text-[13px] text-ink-soft dark:text-[#a9b6ac]">
            Already registered?{" "}
            <Link to="/login" className="cc-link font-semibold">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
