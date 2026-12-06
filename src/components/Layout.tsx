import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useI18n, LANGUAGES } from "../i18n";
import { useTheme } from "../theme";
import { ROLE_LABELS } from "../constants";
import type { Role } from "../types";
import {
  Alert,
  Bell,
  Building,
  Globe,
  Layers,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Plus,
  Search,
  Shield,
  Sun,
  UserRound,
  Users,
  X,
} from "./Icons";
import { Logo, Spinner } from "./ui";

function ThemeToggle({ light = false }: { light?: boolean }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className={`rounded-full p-2 transition ${
        light
          ? "text-[#e6ebdf] hover:bg-white/10"
          : "text-ink-soft hover:bg-parchment dark:text-[#cfd8cd] dark:hover:bg-night-700"
      }`}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

function LanguageSelect({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <label
      className={`relative inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${
        light
          ? "text-[#e6ebdf] hover:bg-white/10"
          : "text-ink-soft hover:bg-parchment dark:text-[#cfd8cd] dark:hover:bg-night-700"
      }`}
    >
      <Globe size={14} />
      <span className="sr-only">Language</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as typeof lang)}
        className="max-w-[64px] cursor-pointer appearance-none bg-transparent pr-0.5 outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} className="text-ink">
            {compact ? l.code.toUpperCase() : l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const publicNav = [
  { to: "/", labelKey: "nav.home", end: true },
  { to: "/map", labelKey: "nav.map" },
  { to: "/how-it-works", labelKey: "nav.how" },
  { to: "/community", labelKey: "nav.community" },
];

export function PublicLayout() {
  const { user, profile, logout } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-cream dark:bg-night-900">
      <header className="sticky top-0 z-40 border-b border-oat/70 bg-cream/85 backdrop-blur-md dark:border-night-700 dark:bg-night-900/85">
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" aria-label="CityCare home" className="shrink-0">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-8 lg:flex" aria-label="Main navigation">
            {publicNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative py-1 text-[11px] font-bold uppercase tracking-[0.18em] transition ${
                    isActive ? "text-ink dark:text-[#f2f5ea]" : "text-ink-muted hover:text-ink dark:text-[#98a69b] dark:hover:text-[#e9efe7]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {t(item.labelKey)}
                    <span
                      className={`absolute -bottom-1 left-0 h-px bg-brass transition-all duration-300 ${
                        isActive ? "w-full opacity-100" : "w-0 opacity-0"
                      }`}
                      aria-hidden="true"
                    />
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <div className="hidden sm:block">
              <LanguageSelect compact />
            </div>
            <ThemeToggle />
            {user ? (
              <div className="flex items-center gap-1">
                <Link
                  to="/dashboard"
                  className="cc-btn-primary ml-0.5 !gap-1.5 !px-3.5 !py-2 text-[12.5px]"
                  aria-label="Open your dashboard"
                >
                  <UserRound size={15} />
                  <span className="hidden sm:inline">{t("nav.dashboard")}</span>
                  {profile?.unreadNotifications ? (
                    <span className="rounded-full bg-sage px-1.5 text-[10px] font-bold text-bottle-deep">
                      {profile.unreadNotifications}
                    </span>
                  ) : null}
                </Link>
                <button
                  onClick={() => void logout()}
                  className="cc-icon-btn"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut size={16} />
                  <span className="hidden md:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <Link to="/login" className="cc-icon-btn" aria-label="Sign in" title="Sign in">
                  <LogIn size={16} />
                  <span className="hidden sm:inline">{t("nav.login")}</span>
                </Link>
                <Link to="/register" className="cc-btn-primary !gap-1.5 !py-2" aria-label="Create an account">
                  <UserRound size={15} />
                  <span className="hidden sm:inline">{t("nav.signup")}</span>
                </Link>
              </div>
            )}
            <button
              className="rounded-full border border-oat p-2 text-ink-soft lg:hidden dark:border-night-600 dark:text-[#cfd8cd]"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={open}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-oat bg-cream px-5 py-4 lg:hidden dark:border-night-700 dark:bg-night-900">
            <nav className="flex flex-col">
              {publicNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="border-b border-oat/60 py-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-soft dark:border-night-700 dark:text-[#a8b6ac]"
                >
                  {t(item.labelKey)}
                </NavLink>
              ))}
              <div className="mt-4 flex items-center gap-2">
                <LanguageSelect />
                {user ? (
                  <>
                    <Link to="/dashboard" className="cc-btn-secondary flex-1">
                      <UserRound size={15} /> {t("nav.dashboard")}
                    </Link>
                    <button onClick={() => void logout()} className="cc-btn-primary flex-1">
                      <LogOut size={15} /> Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="cc-btn-secondary flex-1">
                      <LogIn size={15} /> {t("nav.login")}
                    </Link>
                    <Link to="/register" className="cc-btn-primary flex-1">
                      <UserRound size={15} /> {t("nav.signup")}
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-24 bg-bottle text-[#e8ecdf] dark:bg-[#0a1712]">
        <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8">
          <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Logo light />
              <p className="mt-6 max-w-sm text-[14px] leading-relaxed text-[#dfe6d8]/75">
                CityCare is a civic intelligence platform connecting citizens and municipal departments to report, track
                and resolve public infrastructure issues across India.
              </p>
              <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#d9c79c]">
                {t("footer.tagline")}
              </p>
            </div>
            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#d9c79c]">Platform</h3>
              <ul className="mt-5 space-y-3 text-[14px]">
                {[
                  { to: "/about", label: t("footer.about") },
                  { to: "/contact", label: t("footer.contact") },
                  { to: "/privacy", label: t("footer.privacy") },
                  { to: "/map", label: t("nav.map") },
                ].map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="text-[#e8ecdf]/75 transition hover:text-[#f6f3ea]">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#d9c79c]">For authorities</h3>
              <ul className="mt-5 space-y-3 text-[14px]">
                <li>
                  <Link to="/login" className="text-[#e8ecdf]/75 transition hover:text-[#f6f3ea]">
                    Officer sign in
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="text-[#e8ecdf]/75 transition hover:text-[#f6f3ea]">
                    Create citizen account
                  </Link>
                </li>
                <li>
                  <Link to="/how-it-works" className="text-[#e8ecdf]/75 transition hover:text-[#f6f3ea]">
                    Service workflow
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-14 flex flex-col gap-2 border-t border-white/10 pt-6 text-[11px] text-[#dfe6d8]/55 sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} CityCare. Built for Indian cities.</span>
            <span>Map data © OpenStreetMap contributors</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

type NavItem = { to: string; label: string; icon: React.ComponentType<{ size?: number }>; roles: Role[]; group: string };

const navItems: NavItem[] = [
  { to: "/dashboard", label: "Overview", icon: Layers, roles: ["citizen", "officer", "admin", "super_admin"], group: "Workspace" },
  { to: "/report", label: "Report an issue", icon: Plus, roles: ["citizen", "officer", "admin", "super_admin"], group: "Workspace" },
  { to: "/my-reports", label: "My reports", icon: MapPin, roles: ["citizen"], group: "Workspace" },
  { to: "/track", label: "Track issues", icon: Search, roles: ["citizen"], group: "Workspace" },
  { to: "/authority/reports", label: "Manage reports", icon: Alert, roles: ["officer", "admin", "super_admin"], group: "Operations" },
  { to: "/authority/departments", label: "Departments", icon: Building, roles: ["admin", "super_admin"], group: "Operations" },
  { to: "/authority/team", label: "Team & roles", icon: Users, roles: ["admin", "super_admin"], group: "Operations" },
  { to: "/authority/cities", label: "Cities", icon: Globe, roles: ["super_admin"], group: "Administration" },
  { to: "/authority/audit", label: "Audit log", icon: Shield, roles: ["super_admin"], group: "Administration" },
  { to: "/authority/ai", label: "AI & safeguards", icon: Shield, roles: ["super_admin", "admin", "officer"], group: "Administration" },
  { to: "/map", label: "City map", icon: MapPin, roles: ["citizen", "officer", "admin", "super_admin"], group: "Public" },
  { to: "/community", label: "Community", icon: Users, roles: ["citizen", "officer", "admin", "super_admin"], group: "Public" },
  { to: "/notifications", label: "Notifications", icon: Bell, roles: ["citizen", "officer", "admin", "super_admin"], group: "Account" },
  { to: "/profile", label: "Profile & settings", icon: Users, roles: ["citizen", "officer", "admin", "super_admin"], group: "Account" },
];

const GROUP_ORDER = ["Workspace", "Operations", "Administration", "Public", "Account"];

export function DashboardLayout() {
  const { user, profile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  if (!user) return null;

  const items = navItems.filter((item) => item.roles.includes(user.role));
  const groups = GROUP_ORDER.map((group) => ({ group, items: items.filter((i) => i.group === group) })).filter(
    (g) => g.items.length > 0,
  );
  const current =
    items.find((i) => i.to === location.pathname) ??
    (location.pathname.startsWith("/reports/") || location.pathname.startsWith("/issues/")
      ? { label: "Report" }
      : undefined);
  const initials = user.fullName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-cream dark:bg-night-900">
      <header className="sticky top-0 z-40 border-b border-oat/70 bg-cream/85 backdrop-blur-md dark:border-night-700 dark:bg-night-900/85">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              className="rounded-full border border-oat p-2 text-ink-soft lg:hidden dark:border-night-600 dark:text-[#cfd8cd]"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
            <Link to="/dashboard" aria-label="CityCare dashboard">
              <Logo />
            </Link>
            <span className="mx-2 hidden h-6 w-px bg-oat lg:block dark:bg-night-600" aria-hidden="true" />
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted lg:block dark:text-[#94a396]">
              {current?.label ?? "Workspace"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              to="/notifications"
              className="relative rounded-full p-2 text-ink-soft transition hover:bg-parchment dark:text-[#cfd8cd] dark:hover:bg-night-700"
              aria-label="Notifications"
            >
              <Bell size={17} />
              {profile?.unreadNotifications ? (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-clay px-1 text-[9px] font-bold text-white">
                  {profile.unreadNotifications}
                </span>
              ) : null}
            </Link>
            <div className="hidden sm:block">
              <LanguageSelect compact />
            </div>
            <ThemeToggle />
            <div className="ml-1 hidden items-center gap-2 border-l border-oat pl-3 sm:flex dark:border-night-600">
              <div className="text-right leading-tight">
                <p className="text-[12.5px] font-semibold">{user.fullName}</p>
                <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-bottle text-[11px] font-bold tracking-wide text-[#f2f0e4]">
                {initials}
              </span>
              <button
                onClick={() => void logout()}
                className="cc-icon-btn"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={16} />
                <span className="hidden md:inline">Sign out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1480px]">
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-[276px] overflow-y-auto border-r border-oat/70 bg-cream px-4 py-5 transition-transform lg:sticky lg:top-16 lg:z-0 lg:h-[calc(100vh-4rem)] lg:translate-x-0 lg:bg-transparent dark:border-night-700 dark:bg-night-900 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Logo />
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-2 text-ink-muted">
              <X size={18} />
            </button>
          </div>

          <div className="mb-6 rounded-[16px] border border-oat/80 bg-ivory/70 p-4 dark:border-night-600 dark:bg-night-800/60">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bottle text-[12px] font-bold text-[#f2f0e4]">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold leading-tight">{user.fullName}</p>
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-ink-muted dark:text-[#8b9a8e]">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
            </div>
            {(profile?.departmentName || profile?.cityName) && (
              <p className="mt-3 border-t border-oat/70 pt-3 text-[11px] leading-relaxed text-ink-muted dark:border-night-600 dark:text-[#94a396]">
                {[profile?.departmentName, profile?.cityName].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <nav className="space-y-5" aria-label="Dashboard navigation">
            {groups.map(({ group, items: groupItems }) => (
              <div key={group}>
                <p className="mb-2 px-3 text-[9.5px] font-bold uppercase tracking-[0.22em] text-ink-muted/80 dark:text-[#7d8c81]">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          `group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] font-medium transition ${
                            isActive
                              ? "bg-ivory text-ink shadow-sm ring-1 ring-oat/80 dark:bg-night-800 dark:text-[#f2f5ea] dark:ring-night-600"
                              : "text-ink-soft hover:bg-ivory/60 hover:text-ink dark:text-[#a8b6ac] dark:hover:bg-night-800/60 dark:hover:text-[#e9efe7]"
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span
                              className={`absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-brass transition-opacity ${
                                isActive ? "opacity-100" : "opacity-0"
                              }`}
                              aria-hidden="true"
                            />
                            <Icon size={16} />
                            <span className="truncate">{item.label}</span>
                            {item.to === "/notifications" && profile?.unreadNotifications ? (
                              <span className="ml-auto rounded-full bg-bottle px-1.5 py-0.5 text-[9px] font-bold text-[#f2f0e4] dark:bg-[#2f4a3c]">
                                {profile.unreadNotifications}
                              </span>
                            ) : null}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-8 border-t border-oat/70 pt-4 dark:border-night-600">
            <Link
              to="/"
              className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-[12.5px] text-ink-muted transition hover:bg-ivory hover:text-ink dark:text-[#94a396] dark:hover:bg-night-800"
            >
              ← Public website
            </Link>
            <button
              onClick={() => void logout()}
              className="mt-0.5 flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[12.5px] text-ink-muted transition hover:bg-ivory hover:text-ink lg:hidden dark:text-[#94a396] dark:hover:bg-night-800"
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </aside>

        {open && (
          <div className="fixed inset-0 z-40 bg-bottle-deep/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />
        )}

        <main className="min-w-0 flex-1 px-4 py-7 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-[1180px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export function RequireAuth({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="p-8">
        <Spinner label="Checking your session…" />
      </div>
    );
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <p className="cc-kicker">Restricted area</p>
        <h1 className="cc-serif mt-3 text-[34px]">Access restricted</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft dark:text-[#a8b6ac]">
          This area is only available to {roles.map((r) => ROLE_LABELS[r]).join(", ")} accounts. You are signed in as{" "}
          {ROLE_LABELS[user.role]}.
        </p>
        <Link to="/dashboard" className="cc-btn-primary mt-6">
          Back to your dashboard
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

export function PageHeader({
  kicker,
  title,
  subtitle,
  actions,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 border-b border-oat/80 pb-6 dark:border-night-600">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {kicker && <p className="cc-kicker mb-2">{kicker}</p>}
          <h1 className="cc-serif text-[30px] leading-[1.05] text-ink sm:text-[38px] dark:text-[#f2f5ea]">{title}</h1>
          {subtitle && (
            <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a8b6ac]">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
