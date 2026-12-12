import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
} from "@vis.gl/react-google-maps";
import { motion } from "motion/react";
import {
  Flame,
  Route as RouteIcon,
  Camera,
  MapPin,
  Filter,
  Navigation as NavIcon,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { PlacesAutocomplete } from "../components/PlacesAutocomplete";
import { HeatmapOverlay } from "../components/HeatmapOverlay";
import {
  RouteDisplay,
  RouteMetrics,
  RouteStop,
} from "../components/RouteDisplay";
import { ReportDetailView } from "../components/ReportDetailView";
import { ReportStatusBadge } from "../components/ReportStatusBadge";
import { CivicReport } from "../types/civic";
import { CATEGORY_LABELS } from "../data/showcaseData";

interface MapPageProps {
  user: any;
  isAdmin: boolean;
  mapsApiKey: string;
}

const BENGALURU_CENTER = { lat: 12.9616, lng: 77.6046 };

function pinColors(status: string, severity: number) {
  if (status === "resolved") {
    return { bg: "#177A52", border: "#EFF1F5", glyph: "#EFF1F5" };
  }
  if (status === "in_progress") {
    return { bg: "#2B56E8", border: "#EFF1F5", glyph: "#EFF1F5" };
  }
  if (severity >= 4) {
    return { bg: "#C63626", border: "#EFF1F5", glyph: "#EFF1F5" };
  }
  return { bg: "#14161D", border: "#EFF1F5", glyph: "#EFF1F5" };
}

function MapFlyController({
  target,
}: {
  target: { lat: number; lng: number; zoom?: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (map && target) {
      map.panTo({ lat: target.lat, lng: target.lng });
      if (target.zoom) map.setZoom(target.zoom);
    }
  }, [map, target]);
  return null;
}

export function MapPage({ user, isAdmin, mapsApiKey }: MapPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { reports, dispatchPlans, corroborateReport, updateReportStatus } =
    useCivicData();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [selectedCrewIndex, setSelectedCrewIndex] = useState<number | null>(
    () => {
      const crewParam = searchParams.get("crew");
      return crewParam !== null ? Number(crewParam) : null;
    }
  );
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    searchParams.get("reportId")
  );
  const [flyTarget, setFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(() => {
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));
    if (lat && lng) return { lat, lng, zoom: 15 };
    return null;
  });

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter)
        return false;
      return true;
    });
  }, [reports, statusFilter, categoryFilter]);

  const selectedReport: CivicReport | null = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || null,
    [reports, selectedReportId]
  );

  useEffect(() => {
    const paramReport = searchParams.get("reportId");
    setSelectedReportId(paramReport);

    const crewParam = searchParams.get("crew");
    if (crewParam !== null && !Number.isNaN(Number(crewParam))) {
      setSelectedCrewIndex(Number(crewParam));
    } else {
      setSelectedCrewIndex(null);
    }

    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      setFlyTarget({ lat, lng, zoom: 15 });
    }
  }, [searchParams]);

  useEffect(() => {
    if (selectedReport) {
      setFlyTarget({
        lat: selectedReport.lat,
        lng: selectedReport.lng,
        zoom: 15,
      });
    }
  }, [selectedReport?.id]);

  const activePlan = dispatchPlans[0] || null;
  const activeCrew =
    activePlan &&
    selectedCrewIndex !== null &&
    activePlan.crews[selectedCrewIndex]
      ? activePlan.crews[selectedCrewIndex]
      : null;

  const routeStops: RouteStop[] = useMemo(() => {
    if (!activeCrew) return [];
    const byId: Record<string, CivicReport> = {};
    reports.forEach((r) => {
      byId[r.id] = r;
    });
    return activeCrew.assignedIssueIds
      .map((id) => byId[id])
      .filter((r): r is CivicReport => Boolean(r))
      .map((r) => ({
        lat: r.lat,
        lng: r.lng,
        label: r.address,
      }));
  }, [activeCrew, reports]);

  const updateCrewIndex = (nextIdx: number | null) => {
    setSelectedCrewIndex(nextIdx);
    const next = new URLSearchParams(searchParams);
    if (nextIdx === null) {
      next.delete("crew");
    } else {
      next.set("crew", String(nextIdx));
    }
    setSearchParams(next);
  };

  const selectReport = (rep: CivicReport) => {
    setSelectedReportId(rep.id);
    const next = new URLSearchParams(searchParams);
    next.set("reportId", rep.id);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-4">
      <div className="gallery-surface p-3.5 flex flex-col xl:flex-row xl:items-center gap-3">
        <PlacesAutocomplete
          value={searchQuery}
          onChange={setSearchQuery}
          onPlaceSelect={(place) =>
            setFlyTarget({ lat: place.lat, lng: place.lng, zoom: 15 })
          }
          placeholder="Jump to street, ward, or landmark..."
          className="flex-1 min-w-[200px]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
            {[
              { id: "all", label: "All" },
              { id: "open", label: "Filed" },
              { id: "verified", label: "Verified" },
              { id: "in_progress", label: "Dispatched" },
              { id: "resolved", label: "Resolved" },
            ].map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-2 text-xs font-extrabold transition-colors duration-100 cursor-pointer ${
                  idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
                } ${
                  statusFilter === st.id
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                    : "text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative inline-flex items-center">
            <Filter className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 pointer-events-none" />
            <select
              aria-label="Filter by civic category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="wf-input w-auto pl-8 pr-8 py-2 text-xs font-extrabold"
            >
              <option value="all">All categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`wf-btn wf-btn-sm ${
              showHeatmap ? "wf-btn-primary" : ""
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Heatmap
          </button>

          {activePlan && activePlan.crews.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const nextIdx =
                  selectedCrewIndex === null
                    ? 0
                    : selectedCrewIndex + 1 < activePlan.crews.length
                    ? selectedCrewIndex + 1
                    : null;
                updateCrewIndex(nextIdx);
              }}
              className={`wf-btn wf-btn-sm ${
                selectedCrewIndex !== null ? "wf-btn-ink" : ""
              }`}
            >
              <RouteIcon className="w-3.5 h-3.5" />
              {activeCrew ? activeCrew.crewName.split("—")[0].trim() : "Crew route"}
            </button>
          )}
        </div>
      </div>

      {activeCrew && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="signage-well px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <NavIcon className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <div>
              <span className="font-extrabold text-[var(--color-ink)]">
                {activeCrew.crewName}
              </span>
              <span className="text-[var(--color-ink-2)] ml-2">
                {activeCrew.routeSummary}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs font-extrabold text-[var(--color-status-resolved)]">
            {routeMetrics && (
              <span className="tabular-nums">
                {routeMetrics.stopCount} stops, {routeMetrics.distanceKm} km,{" "}
                {routeMetrics.durationMin} min drive
              </span>
            )}
            <button
              type="button"
              onClick={() => updateCrewIndex(null)}
              className="underline text-[var(--color-danger)] cursor-pointer"
            >
              Clear route
            </button>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 h-[480px] sm:h-[560px] lg:h-[640px] border-2 border-[var(--color-ink)] overflow-hidden relative bg-[var(--color-paper-2)]">
          {mapsApiKey ? (
            <GoogleMap
              defaultCenter={BENGALURU_CENTER}
              defaultZoom={12}
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
              gestureHandling="greedy"
            >
              <MapFlyController target={flyTarget} />
              <HeatmapOverlay reports={filteredReports} visible={showHeatmap} />
              <RouteDisplay
                stops={routeStops}
                strokeColor="#2B56E8"
                onRouteCalculated={setRouteMetrics}
              />

              {filteredReports.map((rep) => {
                const colors = pinColors(rep.status, rep.severity);
                const isSelected = rep.id === selectedReportId;
                return (
                  <AdvancedMarker
                    key={rep.id}
                    position={{ lat: rep.lat, lng: rep.lng }}
                    title={rep.address || rep.category}
                    onClick={() => selectReport(rep)}
                  >
                    <Pin
                      background={colors.bg}
                      borderColor={isSelected ? "#2B56E8" : colors.border}
                      glyphColor={colors.glyph}
                      scale={isSelected ? 1.3 : 1}
                    />
                  </AdvancedMarker>
                );
              })}
            </GoogleMap>
          ) : (
            <div className="h-full flex items-center justify-center p-6 text-center text-sm text-[var(--color-muted)]">
              Google Maps API key is loading...
            </div>
          )}

          <Link
            to="/report"
            className="wf-btn wf-btn-ink wf-btn-sm absolute bottom-4 left-4 z-10 shadow-[var(--shadow-float)]"
          >
            <Camera className="w-4 h-4" />
            Pin new issue
          </Link>
        </div>

        <div className="lg:col-span-4 h-[520px] lg:h-[640px]">
          {selectedReport ? (
            <ReportDetailView
              report={selectedReport}
              user={user}
              isAdmin={isAdmin}
              onClose={() => {
                setSelectedReportId(null);
                const next = new URLSearchParams(searchParams);
                next.delete("reportId");
                setSearchParams(next);
              }}
              onCorroborate={(id) =>
                corroborateReport(id, user?.displayName || "Citizen", user?.uid)
              }
              onStatusChange={(id, status) =>
                updateReportStatus(
                  id,
                  { status },
                  user?.displayName || "Citizen",
                  user?.uid
                )
              }
            />
          ) : (
            <div className="gallery-surface h-full flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-base font-extrabold text-[var(--color-ink)]">
                    Active street ledger
                  </h1>
                  <p className="text-xs text-[var(--color-muted)] tabular-nums mt-0.5">
                    Showing {filteredReports.length} pinned tickets
                  </p>
                </div>
                <MapPin className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[var(--color-rule)]">
                {filteredReports.length === 0 ? (
                  <div className="p-6 text-xs text-[var(--color-muted)] leading-relaxed">
                    No reports match the current filters. Reset the status or category filter to view all pinned tickets.
                  </div>
                ) : (
                  filteredReports.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => selectReport(rep)}
                      className="w-full text-left p-4 hover:bg-[var(--color-paper-2)] transition-colors duration-100 cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-[var(--color-muted)]">
                          {CATEGORY_LABELS[rep.category]} (Sev {rep.severity}/5)
                        </span>
                        <ReportStatusBadge status={rep.status} size="xs" />
                      </div>
                      <p className="text-sm font-extrabold text-[var(--color-ink)] line-clamp-1">
                        {rep.address}
                      </p>
                      <p className="text-xs text-[var(--color-ink-2)] line-clamp-2 leading-relaxed">
                        {rep.description}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
