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
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)]">
        <div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">
            Crew dispatch and ward control
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-2">
            Cluster open civic tickets into field crew routes and plot driving itineraries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedShowcase}
            disabled={seeding}
            className="wf-btn wf-btn-sm"
          >
            {seeding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4" />
            )}
            Seed civic cases
          </button>

          <button
            type="button"
            onClick={handleRunDispatch}
            disabled={runningDispatch || openReports.length === 0}
            className="wf-btn wf-btn-primary wf-btn-sm"
          >
            {runningDispatch ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Routing crews...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate crew plan ({openReports.length} open)
              </>
            )}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 border-2 text-sm flex items-center gap-2 ${
            statusTone === "error"
              ? "border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
              : "border-[var(--color-ink)] bg-[var(--color-paper-2)] text-[var(--color-ink)]"
          }`}
        >
          {statusTone === "error" ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[var(--color-status-resolved)] shrink-0" />
          )}
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          {dispatchPlans.length === 0 ? (
            <div className="gallery-surface p-6 text-sm text-[var(--color-ink-2)] leading-relaxed">
              No active dispatch plans yet. Select &ldquo;Generate crew plan&rdquo;
              to cluster open issues by geography and severity.
            </div>
          ) : (
            dispatchPlans.slice(0, 3).map((plan) => (
              <div
                key={plan.id}
                className="gallery-surface overflow-hidden"
              >
                <div className="px-6 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-[var(--color-ink)]">
                      {plan.planTitle}
                    </h2>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      Autonomous dispatch plan
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-[var(--color-status-resolved)] px-2.5 py-1 border-2 border-[var(--color-status-resolved)] bg-[var(--color-status-resolved-soft)]">
                    {plan.status}
                  </span>
                </div>

                <div className="p-6 space-y-3">
                  {(plan.crews || []).map((crew, idx) => (
                    <div
                      key={idx}
                      className="signage-well p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--color-ink)]">
                          <Truck className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                          <span>{crew.crewName}</span>
                        </div>
                        <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums">
                          {crew.assignedIssueIds?.length || 0} stops
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-2)] leading-relaxed">
                        {crew.routeSummary}
                      </p>
                      <Link
                        to={`/map?crew=${idx}`}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-accent)] underline underline-offset-4 hover:text-[var(--color-ink)] pt-1"
                      >
                        <RouteIcon className="w-3.5 h-3.5" />
                        Plot driving route on map
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="h-[480px] overflow-hidden border-2 border-[var(--color-ink)] bg-[var(--color-paper-2)]">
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
                      background={rep.severity >= 4 ? "#C63626" : "#14161D"}
                      borderColor="#EFF1F5"
                      glyphColor="#EFF1F5"
                    />
                  </AdvancedMarker>
                ))}
              </GoogleMap>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--color-muted)]">
                Loading municipal map...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
