import React, { useState } from "react";
import { UserCheck, Compass, Sun, Moon } from "lucide-react";
import {
  loginWithGoogle,
  loginAnonymously,
  isFirebaseConfigured,
} from "../lib/firebase";
import { CIVIC_IMAGES } from "../data/showcaseData";
import { useTheme } from "../hooks/useTheme";

interface LoginProps {
  onDemoMode: () => void;
}

export function Login({ onDemoMode }: LoginProps) {
  const [busy, setBusy] = useState<"google" | "guest" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { theme, toggleTheme } = useTheme();

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const handleGoogle = async () => {
    setBusy("google");
    setErrorMsg(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setErrorMsg(
        err?.message?.includes("popup-closed")
          ? "Sign-in window was closed. Try again or enter the interactive workspace."
          : "Google Sign-In could not complete. Try Guest Access or Interactive Demo below."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    setBusy("guest");
    setErrorMsg(null);
    try {
      await loginAnonymously();
    } catch {
      onDemoMode();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen surface-stone-gallery grid grid-cols-1 lg:grid-cols-12">
      {/* Left Half: Framed Street Photograph + Ink Signage Plate */}
      <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-12 border-b-2 lg:border-b-0 lg:border-r-2 border-[var(--color-ink)] bg-[var(--color-paper-2)]">
        <div className="flex items-center justify-between text-xs font-extrabold text-[var(--color-ink)]">
          <span>Citizen Desk</span>
          <span className="tabular-nums text-[var(--color-muted)] font-medium">
            12.9716 N, 77.5946 E
          </span>
        </div>

        <figure className="my-8 border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
          <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--color-ink)]">
            <img
              src={CIVIC_IMAGES.heroDusk}
              alt="Bengaluru arterial avenue at dusk under streetlights"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover wf-photo"
            />
          </div>
          <figcaption className="px-4 py-3 border-t-2 border-[var(--color-ink)] text-xs text-[var(--color-muted)]">
            Bengaluru Metro street monitoring corridor
          </figcaption>
        </figure>

        <div className="signage-plate p-6 space-y-3">
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
            Every neighborhood hazard, verified and tracked to completion.
          </h1>
          <p className="text-xs sm:text-sm opacity-80 leading-relaxed max-w-xl">
            Log street photos, video, or voice notes with GPS coordinates and route complaints directly to municipal ward offices.
          </p>
        </div>
      </div>

      {/* Right Half: Sign-In Controls */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-[var(--color-paper)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--color-muted)]">
            Workspace access
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="w-10 h-10 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] transition-colors duration-100 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="my-10 lg:my-auto max-w-md w-full mx-auto space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
              Enter Citizen Desk
            </h2>
            <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
              Sign in with Google to sync reports across devices, or open the interactive Bengaluru workspace.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-xs text-[var(--color-danger)]">
              {errorMsg}
            </div>
          )}

          <div className="space-y-3">
            {isFirebaseConfigured && (
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy !== null}
                className="wf-btn w-full justify-between bg-[var(--color-paper-3)]"
              >
                <span className="inline-flex items-center gap-3">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-4 h-4 shrink-0"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  {busy === "google" ? "Signing in..." : "Sign in with Google"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onDemoMode}
              disabled={busy !== null}
              className="wf-btn wf-btn-primary w-full justify-start"
            >
              <Compass className="w-4 h-4" />
              Open interactive demo workspace
            </button>

            {isFirebaseConfigured && (
              <button
                type="button"
                onClick={handleGuest}
                disabled={busy !== null}
                className="wf-btn w-full justify-start"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {busy === "guest" ? "Connecting..." : "Continue as guest"}
                </span>
              </button>
            )}
          </div>

          <div className="pt-5 border-t-2 border-[var(--color-ink)] grid grid-cols-3 gap-4 text-xs text-[var(--color-muted)]">
            <div>
              <div className="font-extrabold text-[var(--color-ink)]">
                Google Maps
              </div>
              <div className="mt-0.5">Places and routes</div>
            </div>
            <div>
              <div className="font-extrabold text-[var(--color-ink)]">
                Gemini triage
              </div>
              <div className="mt-0.5">Photo and voice</div>
            </div>
            <div>
              <div className="font-extrabold text-[var(--color-ink)]">
                Firestore
              </div>
              <div className="mt-0.5">Live sync</div>
            </div>
          </div>
        </div>

        <p className="text-xs text-[var(--color-muted)]">
          Public infrastructure ledger
        </p>
      </div>
    </div>
  );
}
