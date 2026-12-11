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
      <div className="pb-6 border-b editorial-rule">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400 mb-2">
          {t("Workspace Preferences")}
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#111315] dark:text-[#f4f2ec]">
          {t("Settings & Account")}
        </h1>
      </div>

      <div className="gallery-surface rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#111315] dark:bg-[#f4f2ec] flex items-center justify-center text-white dark:text-[#111315]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-medium text-[#111315] dark:text-[#f4f2ec]">
              {user?.displayName || "Citizen"}
            </h2>
            <p className="font-mono text-xs text-stone-500 dark:text-stone-400">
              {user?.email ||
                (isDemoMode ? "Demo Workspace Session" : "Anonymous Guest")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#d94126]/40 text-[#d94126] hover:bg-[#d94126]/10 text-xs font-mono font-medium transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          {t("Sign Out")}
        </button>
      </div>

      <div className="gallery-surface rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Sun className="w-4 h-4 text-[#d94126]" />
          <div>
            <h3 className="font-serif text-base font-medium text-[#111315] dark:text-[#f4f2ec]">
              {t("Appearance")}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {t("Switch between warm travertine daylight and obsidian dusk.")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: "light" as const, label: t("Light"), icon: Sun },
            { id: "dark" as const, label: t("Dark"), icon: Moon },
            { id: "system" as const, label: t("System"), icon: Monitor },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-medium border transition-colors cursor-pointer ${
                theme === opt.id
                  ? "bg-[#111315] text-white border-[#111315] dark:bg-[#f4f2ec] dark:text-[#111315] dark:border-[#f4f2ec]"
                  : "bg-transparent border-stone-900/15 dark:border-white/15 text-stone-700 dark:text-stone-300 hover:border-stone-900 dark:hover:border-white"
              }`}
            >
              <opt.icon className="w-3.5 h-3.5" />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="gallery-surface rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Globe className="w-4 h-4 text-[#145e42] dark:text-emerald-400" />
          <div>
            <h3 className="font-serif text-base font-medium text-[#111315] dark:text-[#f4f2ec]">
              {t("Interface Language")}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {t("Choose your preferred display locale.")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { code: "en", label: "English" },
            { code: "hi", label: "हिन्दी" },
            { code: "kn", label: "ಕನ್ನಡ" },
            { code: "ta", label: "தமிழ்" },
          ].map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => i18n.changeLanguage(lang.code)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-medium border transition-colors cursor-pointer ${
                i18n.language === lang.code
                  ? "bg-[#111315] text-white border-[#111315] dark:bg-[#f4f2ec] dark:text-[#111315] dark:border-[#f4f2ec]"
                  : "bg-transparent border-stone-900/15 dark:border-white/15 text-stone-700 dark:text-stone-300 hover:border-stone-900 dark:hover:border-white"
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
