import React from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Compass,
  Map as MapIcon,
  Camera,
  FileText,
  BarChart3,
  Shield,
  LogOut,
  Sun,
  Moon,
  Settings as SettingsIcon,
} from "lucide-react";
import { useTheme } from "../hooks/useTheme";

interface NavigationProps {
  user: any;
  isAdmin: boolean;
  isDemoMode: boolean;
  onLogout: () => void;
}

export function Navigation({ user, isAdmin, onLogout }: NavigationProps) {
  const location = useLocation();
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const navLinks = [
    { to: "/", label: t("Overview"), mobileLabel: t("Home"), icon: Compass, end: true },
    { to: "/map", label: t("Live Map"), mobileLabel: t("Map"), icon: MapIcon },
    { to: "/report", label: t("File Report"), mobileLabel: t("Report"), icon: Camera },
    { to: "/my-reports", label: t("My Reports"), mobileLabel: t("Mine"), icon: FileText },
    { to: "/dashboard", label: t("Analytics"), mobileLabel: t("Stats"), icon: BarChart3 },
    ...(isAdmin
      ? [{ to: "/admin", label: t("Dispatch"), mobileLabel: t("Dispatch"), icon: Shield }]
      : []),
  ];

  const shortUserName = (() => {
    const raw = String(user?.displayName || "Citizen").trim();
    return raw.split(/\s+/)[0] || "Citizen";
  })();

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-40 h-16 bg-[var(--color-paper)] border-b-2 border-[var(--color-ink)]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
          <Link
            to="/"
            className="text-lg font-extrabold tracking-[-0.03em] text-[var(--color-ink)] whitespace-nowrap shrink-0 hover:text-[var(--color-accent)] transition-colors duration-100"
          >
            {t("Citizen Desk")}
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 lg:gap-7 h-full min-w-0"
          >
            {navLinks.map((item) => {
              const isActive = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={`relative h-full inline-flex items-center text-sm whitespace-nowrap shrink-0 transition-colors duration-100 ${
                    isActive
                      ? "text-[var(--color-ink)] font-extrabold"
                      : "text-[var(--color-muted)] hover:text-[var(--color-ink)] font-medium"
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--color-accent)]"
                    />
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="w-10 h-10 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] active:translate-y-[1px] transition-[background-color,color,transform] duration-100 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/settings"
              aria-label={t("Settings")}
              title={t("Settings & Account")}
              className={`h-10 inline-flex items-center gap-2 px-3 border-2 border-[var(--color-ink)] text-xs font-extrabold whitespace-nowrap shrink-0 active:translate-y-[1px] transition-[background-color,color,transform] duration-100 ${
                location.pathname === "/settings"
                  ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                  : "text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)]"
              }`}
            >
              <SettingsIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{shortUserName}</span>
            </Link>

            <button
              type="button"
              onClick={onLogout}
              aria-label={t("Sign Out")}
              title={t("Sign Out")}
              className="w-10 h-10 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-accent)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent-ink)] active:translate-y-[1px] transition-[background-color,border-color,color,transform] duration-100 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[var(--color-paper)] border-t-2 border-[var(--color-ink)] grid ${
          navLinks.length >= 6 ? "grid-cols-6" : "grid-cols-5"
        }`}
      >
        {navLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) =>
              `relative min-w-0 flex flex-col items-center justify-center gap-1 px-0.5 text-[10px] leading-none transition-colors duration-100 ${
                isActive
                  ? "text-[var(--color-accent)] font-extrabold"
                  : "text-[var(--color-muted)] font-medium"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-1 h-[3px] bg-[var(--color-accent)]"
                  />
                )}
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.mobileLabel}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
