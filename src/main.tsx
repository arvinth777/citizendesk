import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./lib/i18n";
import App from "./App.tsx";
import "./index.css";

// ── Google Maps Platform Demo Key Quota Defense (Tier 1: Global Interceptors) ──
declare global {
  interface Window {
    gm_authFailure?: () => void;
    ENV?: {
      VITE_GOOGLE_MAPS_API_KEY?: string;
    };
  }
}

if (typeof window !== "undefined") {
  window.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
  };

  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    originalConsoleError.apply(console, args);
    const joined = args.map((a) => String(a ?? "")).join(" ");
    if (
      joined.includes("OverQuotaMapError") ||
      joined.includes("QuotaExceededError") ||
      joined.includes("OVER_QUERY_LIMIT") ||
      joined.includes("RESOURCE_EXHAUSTED")
    ) {
      window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    }
  };
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
