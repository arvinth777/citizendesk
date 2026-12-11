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
    { to: "/", label: t("Overview"), icon: Compass, end: true },
    { to: "/map", label: t("Live Map"), icon: MapIcon },
    { to: "/report", label: t("File Report"), icon: Camera },
    { to: "/my-reports", label: t("My Reports"), icon: FileText },
    { to: "/dashboard", label: t("Analytics"), icon: BarChart3 },
    ...(isAdmin ? [{ to: "/admin", label: t("Dispatch"), icon: Shield }] : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-40 h-16 bg-[var(--color-paper)] border-b-2 border-[var(--color-ink)]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-extrabold tracking-[-0.03em] text-[var(--color-ink)] whitespace-nowrap shrink-0 hover:text-[var(--color-accent)] transition-colors duration-100"
          >
            {t("Citizen Desk")}
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 h-full"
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
              className="w-10 h-10 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] transition-colors duration-100 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/settings"
              aria-label={t("Settings")}
              title={t("Settings & Account")}
              className={`h-10 inline-flex items-center gap-2 px-3 border-2 border-[var(--color-ink)] text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-100 ${
                location.pathname === "/settings"
                  ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                  : "text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)]"
              }`}
            >
              <SettingsIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[96px] truncate hidden sm:inline">
                {user?.displayName || "Citizen"}
              </span>
            </Link>

            <button
              type="button"
              onClick={onLogout}
              aria-label={t("Sign Out")}
              title={t("Sign Out")}
              className="w-10 h-10 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-accent)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent-ink)] transition-colors duration-100 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[var(--color-paper)] border-t-2 border-[var(--color-ink)] px-1 flex items-center justify-around"
      >
        {navLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 px-1.5 py-1 text-[11px] transition-colors duration-100 ${
                isActive
                  ? "text-[var(--color-accent)] font-extrabold"
                  : "text-[var(--color-muted)] font-medium"
              }`
            }
          >
            <item.icon className="w-4 h-4" />
            <span className="whitespace-nowrap truncate max-w-[60px]">
              {item.label}
            </span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
