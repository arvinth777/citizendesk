import React from "react";
import { useTranslation } from "react-i18next";
import { Globe, LogOut, ShieldCheck, Sun, Moon, Monitor } from "lucide-react";
import { useTheme } from "../hooks/useTheme";

interface SettingsProps {
  user: any;
  isDemoMode: boolean;
  onLogout: () => void;
}

export function Settings({ user, isDemoMode, onLogout }: SettingsProps) {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="pb-6 border-b-2 border-[var(--color-ink)]">
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">
          {t("Settings & Account")}
        </h1>
        <p className="text-sm text-[var(--color-muted)] mt-2">
          Manage your active Citizen Desk session, display contrast, and interface language.
        </p>
      </div>

      <div className="gallery-surface p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 bg-[var(--color-ink)] flex items-center justify-center text-[var(--color-paper)] shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-[var(--color-ink)] truncate">
              {user?.displayName || "Citizen"}
            </h2>
            <p className="text-xs text-[var(--color-muted)] truncate">
              {user?.email ||
                (isDemoMode ? "Demo workspace session" : "Anonymous guest")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="wf-btn wf-btn-danger wf-btn-sm"
        >
          <LogOut className="w-4 h-4" />
          {t("Sign Out")}
        </button>
      </div>

      <div className="gallery-surface p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sun className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
          <div>
            <h3 className="text-base font-extrabold text-[var(--color-ink)]">
              {t("Appearance")}
            </h3>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              Switch between platform light and high-contrast night mode.
            </p>
          </div>
        </div>

        <div className="inline-flex border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
          {[
            { id: "light" as const, label: t("Light"), icon: Sun },
            { id: "dark" as const, label: t("Dark"), icon: Moon },
            { id: "system" as const, label: t("System"), icon: Monitor },
          ].map((opt, idx) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold transition-colors duration-100 cursor-pointer ${
                idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
              } ${
                theme === opt.id
                  ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                  : "text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
              }`}
            >
              <opt.icon className="w-3.5 h-3.5" />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="gallery-surface p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Globe className="w-4 h-4 text-[var(--color-status-resolved)] shrink-0" />
          <div>
            <h3 className="text-base font-extrabold text-[var(--color-ink)]">
              {t("Interface Language")}
            </h3>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              {t("Choose your preferred display locale.")}
            </p>
          </div>
        </div>

        <div className="inline-flex flex-wrap border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
          {[
            { code: "en", label: "English" },
            { code: "hi", label: "हिन्दी" },
            { code: "kn", label: "ಕನ್ನಡ" },
            { code: "ta", label: "தமிழ்" },
          ].map((lang, idx) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => i18n.changeLanguage(lang.code)}
              className={`px-3 py-2 text-xs font-extrabold transition-colors duration-100 cursor-pointer ${
                idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
              } ${
                i18n.language === lang.code
                  ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                  : "text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
