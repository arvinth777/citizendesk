import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, CheckCircle2, MapPin, ThumbsUp } from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { CATEGORY_LABELS, CIVIC_IMAGES } from "../data/showcaseData";
import { CivicStoryDeck } from "../components/CivicStoryDeck";
import { BeforeAfterReveal } from "../components/BeforeAfterReveal";
import { LocalCivicPulse } from "../components/LocalCivicPulse";
import { WardOfficialDirectoryWidget } from "../components/WardOfficialDirectoryWidget";
import { ReportStatusBadge } from "../components/ReportStatusBadge";

interface HomeProps {
  user: any;
  isDemoMode: boolean;
}

const HERO_HOTSPOT_POSITIONS = [
  { left: "24%", top: "64%" },
  { left: "57%", top: "50%" },
  { left: "78%", top: "65%" },
];

export function Home({ user }: HomeProps) {
  const { reports, corroborateReport } = useCivicData();
  const [selectedHotspot, setSelectedHotspot] = useState<number>(0);
  const [corroboratedIds, setCorroboratedIds] = useState<Record<string, boolean>>({});

  const metrics = useMemo(() => {
    const active = reports.filter((r) => r.status !== "resolved").length;
    const resolved = reports.filter((r) => r.status === "resolved").length;
    const confirmations = reports.reduce(
      (sum, r) => sum + (r.corroborationCount || 1),
      0
    );
    const avgPriority = reports.length
      ? Math.round(
          reports.reduce((sum, r) => sum + (r.priorityScore || 65), 0) /
            reports.length
        )
      : 0;
    return { active, resolved, confirmations, avgPriority };
  }, [reports]);

  const hotspotReports = useMemo(() => {
    const prioritized = [...reports].sort(
      (a, b) => (b.priorityScore || 0) - (a.priorityScore || 0)
    );
    return prioritized.slice(0, 3);
  }, [reports]);

  const activeHotspotReport = hotspotReports[selectedHotspot] || hotspotReports[0];
  const leadReport = reports[0];
  const secondaryReports = reports.slice(1, 3);
  const ledgerReports = reports.slice(3, 8);

  const handleCorroborate = async (reportId: string, status?: string) => {
    if (status === "resolved" || corroboratedIds[reportId]) return;
    setCorroboratedIds((prev) => ({ ...prev, [reportId]: true }));
    try {
      await corroborateReport(
        reportId,
        user?.displayName || "Citizen",
        user?.uid
      );
    } catch {
      setCorroboratedIds((prev) => {
        const next = { ...prev };
        delete next[reportId];
        return next;
      });
    }
  };

  return (
    <div className="relative">
      {/* HERO: Headline, one sentence, actions, and street monitoring frame all clear above 1280x800 */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pb-8 border-b-2 border-[var(--color-ink)]">
          <div className="lg:col-span-7 min-w-0">
            <h1 className="text-[clamp(2.25rem,4.4vw,4rem)] leading-[0.98] font-extrabold text-[var(--color-ink)]">
              Document the street. Track the repair.
            </h1>
          </div>

          <div className="lg:col-span-5 space-y-5 min-w-0">
            <p className="text-sm leading-relaxed text-[var(--color-ink-2)]">
              Log potholes, water leaks, and dark intersections with GPS coordinates, notify the responsible ward office, and verify completion on the live city map.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/report" className="wf-btn wf-btn-primary">
                <Camera className="w-4 h-4" />
                File a report
              </Link>
              <Link to="/map" className="wf-btn">
                Open live map
              </Link>
            </div>
          </div>
        </div>

        {/* Framed Street View + Square Station Selectors + Ink Readout Plate */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-6 items-stretch">
          <figure className="flex flex-col border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--color-ink)]">
              <img
                src={CIVIC_IMAGES.heroDusk}
                alt="Evening arterial road in Bengaluru under streetlamps"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover wf-photo"
              />

              {hotspotReports.map((report, idx) => {
                const pos = HERO_HOTSPOT_POSITIONS[idx] || HERO_HOTSPOT_POSITIONS[0];
                const isSelected = idx === selectedHotspot;
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => setSelectedHotspot(idx)}
                    style={{ left: pos.left, top: pos.top }}
                    aria-label={`Inspect ${CATEGORY_LABELS[report.category] || report.category} at ${report.address}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-10 h-10 border-2 text-xs font-extrabold tabular-nums cursor-pointer transition-colors duration-100 ${
                      isSelected
                        ? "bg-[var(--color-accent)] border-[var(--color-accent-ink)] text-[var(--color-accent-ink)]"
                        : "bg-[var(--color-ink)] border-[var(--color-paper)] text-[var(--color-accent-2)] hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-ink)]"
                    }`}
                  >
                    0{idx + 1}
                  </button>
                );
              })}
            </div>

            <figcaption className="px-4 py-2.5 border-t-2 border-[var(--color-ink)] flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--color-muted)]">
              <span>Bengaluru Metro street corridor</span>
              <span className="tabular-nums">12.9716 N, 77.5946 E</span>
            </figcaption>
          </figure>

          {/* Active Priority Ticket Signage Plate */}
          {activeHotspotReport && (
            <div className="signage-plate p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--color-ink-rule)]">
                  <span className="text-xs font-medium opacity-80">
                    Active priority stop
                  </span>
                  <div className="inline-flex border-2 border-current">
                    {hotspotReports.map((rep, idx) => (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedHotspot(idx)}
                        className={`px-2.5 py-1 text-xs font-extrabold tabular-nums cursor-pointer transition-colors duration-100 ${
                          idx > 0 ? "border-l-2 border-current" : ""
                        } ${
                          idx === selectedHotspot
                            ? "bg-[var(--color-accent-2)] text-[var(--color-ink)]"
                            : "hover:bg-white/10"
                        }`}
                      >
                        0{idx + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <span className="signage-plate-figure text-4xl leading-none">
                    {activeHotspotReport.priorityScore || 90}
                    <span className="text-base font-medium opacity-70">/100</span>
                  </span>
                  <ReportStatusBadge
                    status={activeHotspotReport.status}
                    size="xs"
                    variant="overlay"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium opacity-75">
                    {CATEGORY_LABELS[activeHotspotReport.category] ||
                      activeHotspotReport.category}{" "}
                    (severity {activeHotspotReport.severity}/5)
                  </div>
                  <p className="text-base font-extrabold leading-snug">
                    {activeHotspotReport.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--color-ink-rule)] flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 opacity-80 truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--color-accent-2)]" />
                  <span className="truncate">
                    {activeHotspotReport.address.split(",")[0]}
                  </span>
                </span>
                <Link
                  to={`/map?reportId=${activeHotspotReport.id}`}
                  className="font-extrabold underline underline-offset-4 hover:text-[var(--color-accent-2)] whitespace-nowrap shrink-0"
                >
                  Inspect on map
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Ink Signage Metrics Band */}
        <div className="mt-6 signage-plate grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-ink-rule)]">
          <div className="p-5">
            <div className="text-xs font-medium opacity-75">Active cases</div>
            <div className="mt-2 signage-plate-figure text-3xl sm:text-4xl leading-none">
              {metrics.active}
            </div>
            <div className="mt-2 text-xs opacity-70">Open across wards</div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium opacity-75">Verified cleared</div>
            <div className="mt-2 signage-plate-figure text-3xl sm:text-4xl leading-none">
              {metrics.resolved}
            </div>
            <div className="mt-2 text-xs opacity-70">Closed with photo proof</div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium opacity-75">
              Neighbor confirmations
            </div>
            <div className="mt-2 signage-plate-figure text-3xl sm:text-4xl leading-none">
              {metrics.confirmations}
            </div>
            <div className="mt-2 text-xs opacity-70">Within 150m radius</div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium opacity-75">
              Average escalation index
            </div>
            <div className="mt-2 signage-plate-figure text-3xl sm:text-4xl leading-none">
              {metrics.avgPriority}
              <span className="text-base font-medium opacity-70">/100</span>
            </div>
            <div className="mt-2 text-xs opacity-70">Triage priority score</div>
          </div>
        </div>
      </section>

      {/* LIVE LOCAL CIVIC PULSE */}
      <LocalCivicPulse />

      {/* DEDICATED WARD OFFICIAL DIRECTORY & DIRECT EMAIL TEMPLATES */}
      <WardOfficialDirectoryWidget />

      {/* FIELD INVESTIGATIONS */}
      <CivicStoryDeck />

      {/* BEFORE & AFTER VERIFICATION */}
      <BeforeAfterReveal />

      {/* PUBLIC LEDGER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)] mb-8">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-ink)]">
            Public ledger
          </h2>
          <Link
            to="/map"
            className="text-xs font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)] whitespace-nowrap"
          >
            Open full spatial map
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-8">
          {leadReport && (
            <article className="gallery-surface flex flex-col">
              <div className="aspect-[16/10] w-full overflow-hidden border-b-2 border-[var(--color-ink)] bg-[var(--color-ink)]">
                <img
                  src={leadReport.photoUrl || CIVIC_IMAGES.waterMain}
                  alt={leadReport.description}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover wf-photo"
                />
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                    <span>
                      {CATEGORY_LABELS[leadReport.category] || leadReport.category}
                    </span>
                    <ReportStatusBadge status={leadReport.status} size="xs" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-[var(--color-ink)] leading-snug">
                    {leadReport.description}
                  </h3>
                  <div className="text-xs text-[var(--color-muted)]">
                    {leadReport.address}
                  </div>
                  {leadReport.escalationSummary && (
                    <p className="text-xs sm:text-sm text-[var(--color-ink-2)] leading-relaxed">
                      {leadReport.escalationSummary}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-[var(--color-rule)] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    disabled={
                      leadReport.status === "resolved" ||
                      corroboratedIds[leadReport.id]
                    }
                    onClick={() =>
                      handleCorroborate(leadReport.id, leadReport.status)
                    }
                    className={`inline-flex items-center gap-2 font-medium disabled:opacity-55 ${
                      leadReport.status === "resolved"
                        ? "cursor-default text-[var(--color-muted)]"
                        : corroboratedIds[leadReport.id]
                        ? "cursor-default text-[var(--color-status-resolved)]"
                        : "cursor-pointer text-[var(--color-ink)] hover:text-[var(--color-accent)]"
                    }`}
                  >
                    {corroboratedIds[leadReport.id] ||
                    leadReport.status === "resolved" ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <ThumbsUp className="w-4 h-4" />
                    )}
                    <span className="tabular-nums">
                      {leadReport.corroborationCount || 1} confirmations
                    </span>
                  </button>

                  <Link
                    to={`/map?reportId=${leadReport.id}`}
                    className="font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                  >
                    Inspect on map
                  </Link>
                </div>
              </div>
            </article>
          )}

          <div className="flex flex-col gap-6">
            {secondaryReports.map((report) => (
              <article
                key={report.id}
                className="gallery-surface flex-1 grid grid-cols-1 sm:grid-cols-[160px_minmax(0,1fr)]"
              >
                <div className="aspect-[4/3] sm:aspect-auto sm:h-full overflow-hidden border-b-2 sm:border-b-0 sm:border-r-2 border-[var(--color-ink)] bg-[var(--color-ink)]">
                  <img
                    src={report.photoUrl || CIVIC_IMAGES.pothole}
                    alt={report.description}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover wf-photo"
                  />
                </div>
                <div className="p-5 flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--color-muted)] truncate">
                        {CATEGORY_LABELS[report.category] || report.category}
                      </span>
                      <ReportStatusBadge status={report.status} size="xs" />
                    </div>
                    <h3 className="text-base font-extrabold text-[var(--color-ink)] leading-snug line-clamp-3">
                      {report.description}
                    </h3>
                    <p className="text-xs text-[var(--color-muted)] truncate">
                      {report.address}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--color-rule)] flex items-center justify-between text-xs">
                    <button
                      type="button"
                      disabled={
                        report.status === "resolved" ||
                        corroboratedIds[report.id]
                      }
                      onClick={() =>
                        handleCorroborate(report.id, report.status)
                      }
                      className={`inline-flex items-center gap-1.5 font-medium disabled:opacity-55 ${
                        report.status === "resolved"
                          ? "cursor-default text-[var(--color-muted)]"
                          : corroboratedIds[report.id]
                          ? "cursor-default text-[var(--color-status-resolved)]"
                          : "cursor-pointer text-[var(--color-ink)] hover:text-[var(--color-accent)]"
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {report.corroborationCount || 1}
                      </span>
                    </button>
                    <Link
                      to={`/map?reportId=${report.id}`}
                      className="font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                    >
                      Locate
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Full-Width Departure-Board Style Ledger Rows */}
        {ledgerReports.length > 0 && (
          <div className="mt-10 border-t-2 border-[var(--color-ink)]">
            {ledgerReports.map((report) => (
              <div
                key={report.id}
                className="py-4 border-b border-[var(--color-rule)] grid grid-cols-1 md:grid-cols-[140px_minmax(0,1fr)_auto] items-center gap-3 hover:bg-[var(--color-paper-2)] transition-colors duration-100 px-2"
              >
                <div className="text-xs font-medium text-[var(--color-muted)] truncate">
                  {CATEGORY_LABELS[report.category] || report.category}
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-extrabold text-[var(--color-ink)] truncate">
                    {report.description}
                  </p>
                  <p className="text-xs text-[var(--color-muted)] truncate">
                    {report.address}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-xs">
                  <ReportStatusBadge status={report.status} size="xs" />
                  <button
                    type="button"
                    disabled={
                      report.status === "resolved" || corroboratedIds[report.id]
                    }
                    onClick={() => handleCorroborate(report.id, report.status)}
                    className={`inline-flex items-center gap-1.5 font-medium disabled:opacity-55 ${
                      report.status === "resolved"
                        ? "cursor-default text-[var(--color-muted)]"
                        : corroboratedIds[report.id]
                        ? "cursor-default text-[var(--color-status-resolved)]"
                        : "cursor-pointer text-[var(--color-ink)] hover:text-[var(--color-accent)]"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      {report.corroborationCount || 1}
                    </span>
                  </button>
                  <Link
                    to={`/map?reportId=${report.id}`}
                    className="font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                  >
                    Map
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12 border-t-2 border-[var(--color-ink)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--color-muted)]">
        <span className="font-extrabold text-[var(--color-ink)]">
          Citizen Desk
        </span>
        <div className="flex flex-wrap items-center gap-6">
          <a
            href="#ward-directory"
            className="hover:text-[var(--color-accent)] underline-offset-4 hover:underline"
          >
            Ward directory
          </a>
          <Link
            to="/report"
            className="hover:text-[var(--color-accent)] underline-offset-4 hover:underline"
          >
            File report
          </Link>
          <Link
            to="/map"
            className="hover:text-[var(--color-accent)] underline-offset-4 hover:underline"
          >
            Spatial map
          </Link>
          <Link
            to="/dashboard"
            className="hover:text-[var(--color-accent)] underline-offset-4 hover:underline"
          >
            Analytics
          </Link>
          <Link
            to="/settings"
            className="hover:text-[var(--color-accent)] underline-offset-4 hover:underline"
          >
            Settings
          </Link>
        </div>
      </footer>
    </div>
  );
}
