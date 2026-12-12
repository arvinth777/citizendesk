import React, { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { APIProvider } from "@vis.gl/react-google-maps";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { auth, isAdminEmail, logout } from "./lib/firebase";
import { CivicDataProvider } from "./context/CivicDataContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Navigation } from "./components/Navigation";
import { useTheme } from "./hooks/useTheme";
import { Home } from "./pages/Home";
import { MapPage } from "./pages/Map";
import { Report } from "./pages/Report";
import { MyReports } from "./pages/MyReports";
import { Dashboard } from "./pages/Dashboard";
import { Admin } from "./pages/Admin";
import { Settings } from "./pages/Settings";
import { Login } from "./pages/Login";
import { CivicChatbotDrawer } from "./components/CivicChatbotDrawer";

function getMapsApiKey(): string {
  return (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    (typeof window !== "undefined" ? window.ENV?.VITE_GOOGLE_MAPS_API_KEY : "") ||
    ""
  );
}

function AnimatedAppRoutes({
  activeUser,
  isAdmin,
  isDemoMode,
  mapsApiKey,
  handleLogout,
}: {
  activeUser: any;
  isAdmin: boolean;
  isDemoMode: boolean;
  mapsApiKey: string;
  handleLogout: () => void;
}) {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          <Route
            path="/"
            element={<Home user={activeUser} isDemoMode={isDemoMode} />}
          />
          <Route
            path="/map"
            element={
              <MapPage
                user={activeUser}
                isAdmin={isAdmin}
                mapsApiKey={mapsApiKey}
              />
            }
          />
          <Route
            path="/report"
            element={
              <Report
                user={activeUser}
                isDemoMode={isDemoMode}
                mapsApiKey={mapsApiKey}
              />
            }
          />
          <Route
            path="/my-reports"
            element={<MyReports user={activeUser} />}
          />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route
            path="/admin"
            element={
              isAdmin ? (
                <Admin
                  user={activeUser}
                  isDemoMode={isDemoMode}
                  mapsApiKey={mapsApiKey}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/settings"
            element={
              <Settings
                user={activeUser}
                isDemoMode={isDemoMode}
                onLogout={handleLogout}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  useTheme();
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    return (
      typeof window !== "undefined" &&
      localStorage.getItem("cd_demo_mode") === "1"
    );
  });
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Mandatory Google Maps Demo Key Quota Banner Listener (Tier 2)
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", handler);
    return () => window.removeEventListener("gmp-quota-exceeded", handler);
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setIsDemoMode(false);
        localStorage.removeItem("cd_demo_mode");
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const enterDemoMode = () => {
    localStorage.setItem("cd_demo_mode", "1");
    setIsDemoMode(true);
  };

  const handleLogout = async () => {
    localStorage.removeItem("cd_demo_mode");
    setIsDemoMode(false);
    await logout();
    setUser(null);
  };

  const activeUser = isDemoMode
    ? {
        uid: "demo-citizen-admin",
        displayName: "Arvinth (Demo)",
        email: "test@citizendesk.dev",
        isAnonymous: false,
      }
    : user;

  const isAdmin = Boolean(
    isDemoMode || (activeUser?.email && isAdminEmail(activeUser.email))
  );

  const mapsApiKey = getMapsApiKey();

  const quotaBanner = quotaExceeded ? (
    <div
      role="alert"
      className="sticky top-0 z-50 bg-[var(--color-accent-2)] border-b-2 border-[var(--color-ink)] px-4 py-2.5 text-[var(--color-accent-2-ink)]"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Google Maps Demo API key daily quota has been reached. Switch to
            your own Google Cloud project key to restore uninterrupted Maps,
            Places, and Routes calls.
          </span>
        </div>
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-extrabold underline hover:no-underline whitespace-nowrap"
        >
          Quota &amp; Billing Guide
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  ) : null;

  if (!authReady) {
    return (
      <div className="min-h-screen surface-stone-gallery flex items-center justify-center px-4">
        <div className="relative z-10 gallery-surface px-6 py-4 text-xs font-extrabold text-[var(--color-ink)]">
          Loading Citizen Desk...
        </div>
      </div>
    );
  }

  const appTree = (
    <ErrorBoundary>
      <BrowserRouter>
        {quotaBanner}
        {!activeUser ? (
          <Login onDemoMode={enterDemoMode} />
        ) : (
          <CivicDataProvider isDemoMode={isDemoMode} userId={activeUser.uid}>
            <div className="min-h-screen surface-stone-gallery relative flex flex-col">
              <Navigation
                user={activeUser}
                isAdmin={isAdmin}
                isDemoMode={isDemoMode}
                onLogout={handleLogout}
              />
              <main
                id="main-content"
                className="relative z-10 flex-1 pb-28 md:pb-20"
              >
                <AnimatedAppRoutes
                  activeUser={activeUser}
                  isAdmin={isAdmin}
                  isDemoMode={isDemoMode}
                  mapsApiKey={mapsApiKey}
                  handleLogout={handleLogout}
                />
              </main>
              <CivicChatbotDrawer />
            </div>
          </CivicDataProvider>
        )}
      </BrowserRouter>
    </ErrorBoundary>
  );

  return mapsApiKey ? (
    <APIProvider apiKey={mapsApiKey}>{appTree}</APIProvider>
  ) : (
    appTree
  );
}
