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
    return { bg: "#145e42", border: "#f6f4ef", glyph: "#f6f4ef" };
  }
  if (status === "in_progress") {
    return { bg: "#b45309", border: "#f6f4ef", glyph: "#f6f4ef" };
  }
  if (severity >= 4) {
    return { bg: "#d94126", border: "#f6f4ef", glyph: "#f6f4ef" };
  }
  return { bg: "#111315", border: "#f6f4ef", glyph: "#f6f4ef" };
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
      {/* Top Architectural Spatial Toolbar */}
      <div className="gallery-surface rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
        <PlacesAutocomplete
          value={searchQuery}
          onChange={setSearchQuery}
          onPlaceSelect={(place) =>
            setFlyTarget({ lat: place.lat, lng: place.lng, zoom: 15 })
          }
          placeholder="Jump to street, ward, or landmark..."
          className="flex-1 min-w-[220px]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-stone-900/12 dark:border-white/12 bg-white/80 dark:bg-stone-900/70 p-0.5">
            {[
              { id: "all", label: "All" },
              { id: "open", label: "Filed" },
              { id: "verified", label: "Verified" },
              { id: "in_progress", label: "Dispatched" },
              { id: "resolved", label: "Resolved" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                  statusFilter === st.id
                    ? "bg-[#111315] text-white dark:bg-[#f4f2ec] dark:text-[#111315]"
                    : "text-stone-600 dark:text-stone-300 hover:text-[#111315] dark:hover:text-white"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative inline-flex items-center">
            <Filter className="w-3.5 h-3.5 text-stone-500 absolute left-2.5 pointer-events-none" />
            <select
              aria-label="Filter by civic category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="pl-8 pr-7 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] focus:outline-none"
            >
              <option value="all">All Categories</option>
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
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-mono font-medium transition-colors cursor-pointer ${
              showHeatmap
                ? "bg-[#d94126] text-white border-[#d94126]"
                : "bg-white dark:bg-stone-900 border-stone-900/12 dark:border-white/12 text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white"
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-mono font-medium transition-colors cursor-pointer ${
                selectedCrewIndex !== null
                  ? "bg-[#145e42] text-white border-[#145e42]"
                  : "bg-white dark:bg-stone-900 border-stone-900/12 dark:border-white/12 text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white"
              }`}
            >
              <RouteIcon className="w-3.5 h-3.5" />
              {activeCrew ? activeCrew.crewName.split("—")[0].trim() : "Crew Route"}
            </button>
          )}
        </div>
      </div>

      {/* Active Crew Route Banner */}
      {activeCrew && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="gallery-surface rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <NavIcon className="w-4 h-4 text-[#145e42] dark:text-emerald-400 shrink-0" />
            <div>
              <span className="font-mono font-semibold text-[#111315] dark:text-[#f4f2ec]">
                {activeCrew.crewName}
              </span>
              <span className="text-stone-600 dark:text-stone-300 ml-2">
                {activeCrew.routeSummary}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-[#145e42] dark:text-emerald-400">
            {routeMetrics && (
              <span className="tabular-nums font-semibold">
                {routeMetrics.stopCount} stops · {routeMetrics.distanceKm} km ·{" "}
                {routeMetrics.durationMin} min drive
              </span>
            )}
            <button
              type="button"
              onClick={() => updateCrewIndex(null)}
              className="underline text-[#d94126] cursor-pointer"
            >
              Clear Route
            </button>
          </div>
        </motion.div>
      )}

      {/* Split Live Map + Architectural Case Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 h-[560px] lg:h-[640px] rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 shadow-xl relative bg-stone-200 dark:bg-stone-900">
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
                strokeColor="#145e42"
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
                      borderColor={isSelected ? "#d94126" : colors.border}
                      glyphColor={colors.glyph}
                      scale={isSelected ? 1.3 : 1}
                    />
                  </AdvancedMarker>
                );
              })}
            </GoogleMap>
          ) : (
            <div className="h-full flex items-center justify-center p-6 text-center font-mono text-sm text-stone-600 dark:text-stone-400">
              Google Maps API key is loading...
            </div>
          )}

          <Link
            to="/report"
            className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] text-white text-xs font-mono font-medium shadow-xl transition-colors"
          >
            <Camera className="w-4 h-4" />
            Pin New Issue
          </Link>
        </div>

        <div className="lg:col-span-4 h-[560px] lg:h-[640px]">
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
            <div className="gallery-surface rounded-2xl h-full flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b editorial-rule flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg font-medium text-[#111315] dark:text-[#f4f2ec]">
                    Active Street Ledger
                  </h2>
                  <p className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    Showing {filteredReports.length} pinned tickets
                  </p>
                </div>
                <MapPin className="w-4 h-4 text-[#d94126]" />
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-stone-900/8 dark:divide-white/8">
                {filteredReports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => selectReport(rep)}
                    className="w-full text-left p-4 hover:bg-stone-900/[0.03] dark:hover:bg-white/[0.03] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                      <span className="text-stone-500 dark:text-stone-400">
                        {CATEGORY_LABELS[rep.category]} · Sev {rep.severity}
                      </span>
                      <ReportStatusBadge status={rep.status} size="xs" />
                    </div>
                    <p className="font-serif text-sm font-medium text-[#111315] dark:text-[#f4f2ec] line-clamp-1">
                      {rep.address}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-2">
                      {rep.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
