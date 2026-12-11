import React, { useState, useEffect } from "react";
import {
  X,
  ThumbsUp,
  Share2,
  Check,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Loader2,
  Mail,
  Scale,
  ExternalLink,
} from "lucide-react";
import { CivicReport, CivicStatus, MunicipalityInfo } from "../types/civic";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  CIVIC_IMAGES,
} from "../data/showcaseData";
import { ReportActivityLog } from "./ReportActivityLog";
import { WardDirectoryPanel } from "./WardDirectoryPanel";
import { ComplaintEmailModal } from "./ComplaintEmailModal";
import { ReportStatusBadge, STATUS_STYLE_MAP } from "./ReportStatusBadge";

interface InlineDecisionSummary {
  safetyHazard?: { probability: number; confidence: number } | null;
  urgentEscalation?: { probability: number; confidence: number } | null;
  routingDepartment?: { choice: string; confidence: number } | null;
  severityRubric?: { score: number; maxIndex: number; normalized: number } | null;
  totalOutputTokens?: number;
}

interface InlineMapsGrounding {
  markdown: string;
  places: { title: string; uri: string }[];
}

interface ReportDetailViewProps {
  report: CivicReport;
  user: any;
  isAdmin: boolean;
  onClose: () => void;
  onCorroborate: (id: string) => Promise<void> | void;
  onStatusChange: (id: string, status: CivicStatus) => Promise<void> | void;
}

export function ReportDetailView({
  report,
  user,
  isAdmin,
  onClose,
  onCorroborate,
  onStatusChange,
}: ReportDetailViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [wardInfo, setWardInfo] = useState<MunicipalityInfo | null>(
    report.municipalityInfo || null
  );
  const [loadingWard, setLoadingWard] = useState(false);
  const [wardError, setWardError] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [busyCorroborate, setBusyCorroborate] = useState(false);
  const [hasCorroborated, setHasCorroborated] = useState(false);
  const [busyStatus, setBusyStatus] = useState<CivicStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [decisionAudit, setDecisionAudit] = useState<InlineDecisionSummary | null>(null);
  const [loadingDecision, setLoadingDecision] = useState(false);
  const [decisionErr, setDecisionErr] = useState<string | null>(null);
  const [nearbyFacilities, setNearbyFacilities] = useState<InlineMapsGrounding | null>(null);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [nearbyErr, setNearbyErr] = useState<string | null>(null);

  useEffect(() => {
    setWardInfo(report.municipalityInfo || null);
    setWardError(null);
    setEmailModalOpen(false);
    setCopiedLink(false);
    setHasCorroborated(false);
    setActionError(null);
    setDecisionAudit(null);
    setDecisionErr(null);
    setNearbyFacilities(null);
    setNearbyErr(null);
  }, [report.id, report.municipalityInfo]);

  const handleCorroborateClick = async () => {
    if (busyCorroborate || hasCorroborated || report.status === "resolved") return;
    setBusyCorroborate(true);
    setActionError(null);
    try {
      await onCorroborate(report.id);
      setHasCorroborated(true);
    } catch (err: any) {
      setActionError(err?.message || "Could not confirm this issue right now.");
    } finally {
      setBusyCorroborate(false);
    }
  };

  const handleStatusClick = async (st: CivicStatus) => {
    if (busyStatus || report.status === st) return;
    setBusyStatus(st);
    setActionError(null);
    try {
      await onStatusChange(report.id, st);
    } catch (err: any) {
      setActionError(err?.message || "Could not update case status.");
    } finally {
      setBusyStatus(null);
    }
  };

  const canModifyStatus =
    isAdmin || (user?.uid && user.uid === report.reporterId);

  const handleShare = () => {
    const url = `${window.location.origin}/map?reportId=${report.id}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
      })
      .catch(() => {});
  };

  const handleScanWardOfficials = async () => {
    setLoadingWard(true);
    setWardError(null);
    try {
      const res = await fetch("/api/find-municipality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: report.lat,
          lng: report.lng,
          address: report.address,
          category: report.category,
          description: report.description,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Could not pull full ward directory right now."
        );
      }
      setWardInfo(data as MunicipalityInfo);
    } catch (err: any) {
      setWardError(
        err?.message || "Could not pull full ward directory right now."
      );
    } finally {
      setLoadingWard(false);
    }
  };

  const handleRunDecisionAudit = async () => {
    setLoadingDecision(true);
    setDecisionErr(null);
    try {
      const res = await fetch("/api/decision-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: report.description,
          address: report.address,
          category: report.category,
          photoUrl: report.photoUrl || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Decision audit unavailable right now.");
      }
      setDecisionAudit(data as InlineDecisionSummary);
    } catch (err: any) {
      setDecisionErr(err?.message || "Could not run calibrated decision audit.");
    } finally {
      setLoadingDecision(false);
    }
  };

  const handleFindNearbyFacilities = async () => {
    setLoadingNearby(true);
    setNearbyErr(null);
    try {
      const res = await fetch("/api/maps-grounding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: report.lat,
          lng: report.lng,
          address: report.address,
          category: report.category,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Nearby facilities lookup failed.");
      }
      setNearbyFacilities({
        markdown: String(data.markdown || ""),
        places: Array.isArray(data.places) ? data.places : [],
      });
    } catch (err: any) {
      setNearbyErr(err?.message || "Could not find nearby facilities right now.");
    } finally {
      setLoadingNearby(false);
    }
  };

  return (
    <div className="gallery-surface rounded-2xl overflow-hidden flex flex-col h-full max-h-full">
      <div className="px-5 py-4 border-b editorial-rule flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1 font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <span className="text-[#d94126] font-semibold">
              {CATEGORY_LABELS[report.category] || report.category}
            </span>
            <span>·</span>
            <span className="tabular-nums">Priority {report.priorityScore}</span>
          </div>
          <h3 className="font-serif text-base font-medium text-[#111315] dark:text-[#f4f2ec] leading-snug">
            {report.address || "Pinned Civic Location"}
          </h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close report dossier"
          className="p-1.5 rounded-lg text-stone-500 hover:text-[#111315] dark:hover:text-white hover:bg-stone-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-4 flex-1">
        {/* Documentary Exhibit */}
        <div className="space-y-2">
          <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-stone-950 border border-black/10 dark:border-white/10">
            {report.mediaType === "video" && report.photoUrl ? (
              <video
                src={report.photoUrl}
                controls
                className="w-full h-full object-contain"
              />
            ) : (
              <img
                src={report.photoUrl || CIVIC_IMAGES.pothole}
                alt={report.address}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 dark:text-stone-400">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MapPin className="w-3 h-3 text-[#d94126]" />
              {report.lat.toFixed(5)}°, {report.lng.toFixed(5)}°
            </span>
            <ReportStatusBadge status={report.status} size="xs" />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
            {report.description}
          </p>
          <p className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
            Severity {report.severity}/5 · Filed by {report.reporterName}
          </p>
        </div>

        {report.escalationSummary && (
          <div className="p-3.5 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule">
            <div className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#145e42] dark:text-emerald-400" />
              Municipal Escalation Brief
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
              {report.escalationSummary}
            </p>
          </div>
        )}

        {actionError && (
          <p className="text-xs text-[#d94126]">{actionError}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={
              report.status === "resolved" || busyCorroborate || hasCorroborated
            }
            onClick={handleCorroborateClick}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white text-xs font-mono font-medium disabled:opacity-45 transition-colors cursor-pointer"
          >
            {busyCorroborate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : hasCorroborated ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <ThumbsUp className="w-3.5 h-3.5" />
            )}
            <span className="tabular-nums">
              {hasCorroborated ? "Confirmed" : "Confirm Issue"} (
              {report.corroborationCount || 0})
            </span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white transition-colors cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#145e42] dark:text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                Share
              </>
            )}
          </button>
        </div>

        {/* Full Ward Officer Directory & Real Gmail Dispatch */}
        <div className="pt-3 border-t editorial-rule space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold">
              Ward Officials &amp; Escalation
            </span>
            <button
              type="button"
              onClick={handleScanWardOfficials}
              disabled={loadingWard}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#145e42] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {loadingWard ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Fetching Hierarchy...
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" />
                  {wardInfo ? "Refresh Full Ward Chain" : "Pull Ward Officials"}
                </>
              )}
            </button>
          </div>

          {wardError && (
            <p className="text-xs text-[#d94126]">{wardError}</p>
          )}

          {wardInfo ? (
            <WardDirectoryPanel
              info={wardInfo}
              onOpenEmailModal={() => setEmailModalOpen(true)}
              hasPhoto={Boolean(report.photoUrl)}
            />
          ) : (
            <button
              type="button"
              onClick={handleScanWardOfficials}
              disabled={loadingWard}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 hover:border-[#d94126] text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] transition-colors cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-[#d94126]" />
              Find Ward Councillor &amp; Engineers to Email
            </button>
          )}
        </div>

        {/* Inline Calibrated Decision Audit & Google Maps Grounding */}
        <div className="pt-3 border-t editorial-rule space-y-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold">
            AI Risk &amp; Proximity Checks
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={loadingDecision}
              onClick={handleRunDecisionAudit}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-900/15 dark:border-white/15 hover:border-[#d94126] text-[11px] font-mono font-medium text-[#111315] dark:text-[#f4f2ec] transition-colors disabled:opacity-55 cursor-pointer"
            >
              {loadingDecision ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d94126]" />
              ) : (
                <Scale className="w-3.5 h-3.5 text-[#d94126]" />
              )}
              Calibrated Decision Audit
            </button>
            <button
              type="button"
              disabled={loadingNearby}
              onClick={handleFindNearbyFacilities}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-900/15 dark:border-white/15 hover:border-[#145e42] text-[11px] font-mono font-medium text-[#111315] dark:text-[#f4f2ec] transition-colors disabled:opacity-55 cursor-pointer"
            >
              {loadingNearby ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#145e42]" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-[#145e42] dark:text-emerald-400" />
              )}
              Nearby Impacted Places
            </button>
          </div>

          {decisionErr && <p className="text-xs text-[#d94126]">{decisionErr}</p>}
          {decisionAudit && (
            <div className="p-3 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule space-y-2 text-xs">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-stone-500">
                <span>gemini-decision-1 Audit</span>
                <span className="tabular-nums">
                  {decisionAudit.totalOutputTokens ?? 0} output tokens
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                {decisionAudit.safetyHazard && (
                  <div className="p-2 rounded-lg bg-white/70 dark:bg-stone-900/60 border border-stone-900/10 dark:border-white/10">
                    <div className="text-[10px] text-stone-500">Safety Hazard</div>
                    <div className="font-semibold text-[#d94126]">
                      {Math.round(decisionAudit.safetyHazard.probability * 100)}%
                    </div>
                  </div>
                )}
                {decisionAudit.urgentEscalation && (
                  <div className="p-2 rounded-lg bg-white/70 dark:bg-stone-900/60 border border-stone-900/10 dark:border-white/10">
                    <div className="text-[10px] text-stone-500">Urgent Dispatch</div>
                    <div className="font-semibold text-[#145e42] dark:text-emerald-400">
                      {Math.round(decisionAudit.urgentEscalation.probability * 100)}%
                    </div>
                  </div>
                )}
              </div>
              {decisionAudit.routingDepartment && (
                <div className="text-[11px] text-stone-700 dark:text-stone-300">
                  <span className="font-mono text-[10px] uppercase text-stone-500 mr-1.5">
                    Route:
                  </span>
                  <span className="font-semibold">
                    {decisionAudit.routingDepartment.choice.replace(/_/g, " ")}
                  </span>
                  {decisionAudit.severityRubric && (
                    <span className="font-mono text-[10px] text-stone-500 ml-2">
                      · Rubric {decisionAudit.severityRubric.score + 1}/
                      {decisionAudit.severityRubric.maxIndex + 1}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {nearbyErr && <p className="text-xs text-[#d94126]">{nearbyErr}</p>}
          {nearbyFacilities && (
            <div className="p-3 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule space-y-2 text-xs">
              <div className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                Google Maps Grounded Facilities ({nearbyFacilities.places.length})
              </div>
              {nearbyFacilities.places.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {nearbyFacilities.places.slice(0, 6).map((p) => (
                    <a
                      key={p.uri}
                      href={p.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900/70 border border-stone-900/12 dark:border-white/12 text-[11px] text-[#111315] dark:text-[#f4f2ec] hover:border-[#145e42] transition-colors"
                    >
                      <span className="max-w-[170px] truncate">{p.title}</span>
                      <ExternalLink className="w-3 h-3 text-[#145e42] dark:text-emerald-400 shrink-0" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-stone-600 dark:text-stone-400 line-clamp-3">
                  {nearbyFacilities.markdown}
                </p>
              )}
            </div>
          )}
        </div>

        {canModifyStatus && (
          <div className="space-y-2 pt-3 border-t editorial-rule">
            <span className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Update Case Status
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                ["open", "verified", "in_progress", "resolved"] as CivicStatus[]
              ).map((st) => {
                const isActive = report.status === st;
                const spec = STATUS_STYLE_MAP[st];
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={busyStatus !== null}
                    onClick={() => handleStatusClick(st)}
                    className={`py-1.5 px-2 rounded-lg font-mono text-[10px] font-semibold border transition-[background-color,border-color,color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer disabled:opacity-55 inline-flex items-center justify-center gap-1 ${
                      isActive
                        ? spec.activeButton
                        : "bg-transparent border-stone-900/12 dark:border-white/12 text-stone-600 dark:text-stone-300 hover:border-stone-900/40 dark:hover:border-white/40 hover:bg-stone-900/[0.03] dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    {isActive && spec.isLivePulse && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-current animate-status-breathe shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{STATUS_LABELS[st]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {report.resolutionPhotoUrl && (
          <div className="p-3 rounded-xl bg-[#145e42]/10 border border-[#145e42]/25 space-y-2">
            <div className="font-mono text-[11px] font-semibold text-[#145e42] dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              After-Repair Verification Proof
            </div>
            <img
              src={report.resolutionPhotoUrl}
              alt="Resolved civic repair proof"
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover rounded-lg"
            />
          </div>
        )}

        <ReportActivityLog
          reportId={report.id}
          user={user}
          isDemoReport={report.id.startsWith("cd-case-")}
        />
      </div>

      {wardInfo && (
        <ComplaintEmailModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          municipalityInfo={wardInfo}
          address={report.address}
          lat={report.lat}
          lng={report.lng}
          category={report.category}
          severity={report.severity}
          description={report.description}
          mediaUrl={report.photoUrl || CIVIC_IMAGES.pothole}
          mediaPreview={report.photoUrl || CIVIC_IMAGES.pothole}
        />
      )}
    </div>
  );
}
