import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import { AlertBox, Logo } from "../components/ui";
import { ArrowRight } from "../components/Icons";

const DEMO_ACCOUNTS = [
  { label: "Citizen", email: "citizen@citycare.in" },
  { label: "Department officer", email: "roads@citycare.in" },
  { label: "City admin", email: "admin@citycare.in" },
  { label: "Super admin", email: "super@citycare.in" },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/login" ? from : "/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-72px)] lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="relative hidden overflow-hidden bg-bottle lg:block">
        <img
          src="/images/auth-street.jpg"
          alt="A municipal worker beside a freshly repaired footpath in an Indian neighbourhood"
          className="h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bottle-deep via-bottle-deep/45 to-bottle-deep/20" />
        <div className="absolute inset-0 flex flex-col justify-between p-10 xl:p-14">
          <Logo light />
          <div className="max-w-md">
            <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#d9c79c]">The civic record</p>
            <p className="cc-serif mt-5 text-[38px] leading-[1.06] text-[#f7f4e9] xl:text-[46px]">
              Every street has a story. Every repair should have a record.
            </p>
            <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-[#e2e8da]/75">
              Citizens, officers and administrators work from the same timeline — from the first photograph to the final
              inspection.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d9c79c]">
            <span className="h-px w-8 bg-[#d9c79c]/60" aria-hidden="true" />
            Pune · Nagpur · and beyond
          </div>
        </div>
      </aside>

      <div className="flex items-center justify-center px-5 py-14 sm:px-10 lg:py-16">
        <div className="w-full max-w-[404px]">
          <div className="lg:hidden">
            <Logo />
          </div>
          <p className="cc-kicker mt-8 lg:mt-0">Citizen & authority access</p>
          <h1 className="cc-serif mt-3 text-[38px] leading-none text-ink dark:text-[#f2f5ea]">Welcome back.</h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            Sign in with the email address registered with your city or citizen account.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            {error && <AlertBox tone="error">{error}</AlertBox>}
            <div>
              <label className="cc-label" htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                className="cc-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="cc-label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                className="cc-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
              />
            </div>
            <button type="submit" disabled={busy} className="cc-btn-primary group w-full !py-3">
              {busy ? "Signing in…" : "Sign in"}
              <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" />
            </button>
          </form>

          <p className="mt-5 text-[13px] text-ink-soft dark:text-[#a9b6ac]">
            New to CityCare?{" "}
            <Link to="/register" className="cc-link font-semibold">
              Create a citizen account
            </Link>
          </p>

          {import.meta.env.DEV && (
            <div className="mt-10 border-t border-oat/80 pt-5 dark:border-night-600">
              <p className="cc-kicker">Demo accounts · seeded</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword("CityCare@123");
                    }}
                    className="rounded-[10px] border border-oat/80 px-3 py-2 text-left transition hover:border-forest-500/60 hover:bg-ivory dark:border-night-600 dark:hover:bg-night-700"
                  >
                    <span className="block text-[11px] font-semibold text-ink dark:text-[#e9efe7]">{account.label}</span>
                    <span className="text-[10.5px] text-ink-muted dark:text-[#8b9a8e]">{account.email}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[10.5px] text-ink-muted dark:text-[#8b9a8e]">
                Shared password <code className="font-semibold">CityCare@123</code>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
