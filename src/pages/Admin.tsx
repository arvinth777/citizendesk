import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Map as GoogleMap, AdvancedMarker, Pin } from "@vis.gl/react-google-maps";
import {
  Sparkles,
  Loader2,
  Route as RouteIcon,
  Database,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Truck,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";

interface AdminProps {
  user: any;
  isDemoMode: boolean;
  mapsApiKey: string;
}

export function Admin({ user, isDemoMode, mapsApiKey }: AdminProps) {
  const {
    reports,
    dispatchPlans,
    saveDispatchPlan,
    seedShowcaseToFirestore,
  } = useCivicData();

  const [runningDispatch, setRunningDispatch] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<"success" | "error">("success");

  const openReports = reports.filter(
    (r) => r.status === "open" || r.status === "verified"
  );

  const handleRunDispatch = async () => {
    setRunningDispatch(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/run-dispatch-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openReports }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Could not generate crew dispatch plan right now."
        );
      }
      if (data.plan && data.plan.crews) {
        await saveDispatchPlan({
          planTitle: data.plan.planTitle || "Municipal Dispatch Plan",
          status: "active",
          crews: data.plan.crews,
          createdBy: user?.uid || "admin",
        });
        setStatusTone("success");
        setStatusMessage(
          `Dispatch plan "${data.plan.planTitle}" generated with ${data.plan.crews.length} repair crews.`
        );
      } else {
        setStatusTone("success");
        setStatusMessage(data.message || "No open reports to dispatch.");
      }
    } catch (err: any) {
      setStatusTone("error");
      setStatusMessage(
        err?.message || "Could not generate crew dispatch plan right now."
      );
    } finally {
      setRunningDispatch(false);
    }
  };

  const handleSeedShowcase = async () => {
    setSeeding(true);
    setStatusMessage(null);
    try {
      const count = await seedShowcaseToFirestore();
      setStatusTone("success");
      setStatusMessage(
        isDemoMode
          ? `Loaded ${count} photorealistic civic showcase reports into Demo Workspace.`
          : `Seeded ${count} realistic civic showcase reports into live Firestore.`
      );
    } catch (err: any) {
      setStatusTone("error");
      setStatusMessage(err?.message || "Seeding failed.");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b editorial-rule">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400 mb-2">
            Municipal Operations Desk
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#111315] dark:text-[#f4f2ec]">
            Crew Dispatch &amp; Ward Control
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedShowcase}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 hover:border-stone-900 dark:hover:border-white text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] transition-colors cursor-pointer"
          >
            {seeding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4 text-stone-500 dark:text-stone-400" />
            )}
            Seed Realistic Civic Cases
          </button>

          <button
            type="button"
            onClick={handleRunDispatch}
            disabled={runningDispatch || openReports.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white text-xs font-mono font-medium transition-colors disabled:opacity-55 cursor-pointer"
          >
            {runningDispatch ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Routing Crews with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Crew Dispatch Plan ({openReports.length} Open)
              </>
            )}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`gallery-surface rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
            statusTone === "error"
              ? "text-[#d94126] border-[#d94126]/35"
              : "text-[#111315] dark:text-[#f4f2ec]"
          }`}
        >
          {statusTone === "error" ? (
            <AlertCircle className="w-4 h-4 text-[#d94126] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#145e42] dark:text-emerald-400 shrink-0" />
          )}
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          {dispatchPlans.length === 0 ? (
            <div className="gallery-surface rounded-2xl p-6 text-sm text-stone-600 dark:text-stone-300">
              No active dispatch plans yet. Click &ldquo;Generate Crew Dispatch
              Plan&rdquo; to cluster open issues by geography and severity.
            </div>
          ) : (
            dispatchPlans.slice(0, 3).map((plan) => (
              <div
                key={plan.id}
                className="gallery-surface rounded-2xl overflow-hidden"
              >
                <div className="px-6 py-4 border-b editorial-rule flex items-center justify-between">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
                      Autonomous Dispatch Plan
                    </p>
                    <h3 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec]">
                      {plan.planTitle}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] uppercase font-semibold text-[#145e42] dark:text-emerald-400">
                    {plan.status}
                  </span>
                </div>

                <div className="p-6 space-y-3">
                  {(plan.crews || []).map((crew, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#111315] dark:text-[#f4f2ec]">
                          <Truck className="w-4 h-4 text-[#d94126]" />
                          <span>{crew.crewName}</span>
                        </div>
                        <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                          {crew.assignedIssueIds?.length || 0} stops
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                        {crew.routeSummary}
                      </p>
                      <Link
                        to={`/map?crew=${idx}`}
                        className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#145e42] dark:text-emerald-400 hover:underline pt-1"
                      >
                        <RouteIcon className="w-3.5 h-3.5" />
                        Plot Google Maps Driving Route
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="h-[480px] rounded-2xl overflow-hidden border editorial-rule shadow-xl bg-stone-200 dark:bg-stone-900">
            {mapsApiKey ? (
              <GoogleMap
                defaultCenter={{ lat: 12.9616, lng: 77.6046 }}
                defaultZoom={12}
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                gestureHandling="greedy"
              >
                {openReports.map((rep) => (
                  <AdvancedMarker
                    key={rep.id}
                    position={{ lat: rep.lat, lng: rep.lng }}
                    title={rep.address}
                  >
                    <Pin
                      background={rep.severity >= 4 ? "#d94126" : "#111315"}
                      borderColor="#f6f4ef"
                      glyphColor="#f6f4ef"
                    />
                  </AdvancedMarker>
                ))}
              </GoogleMap>
            ) : (
              <div className="h-full flex items-center justify-center font-mono text-xs text-stone-500">
                Loading municipal map...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
