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
    <div className="gallery-surface overflow-hidden flex flex-col h-full max-h-full">
      <div className="px-5 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1 text-xs">
            <span className="text-[var(--color-accent)] font-extrabold">
              {CATEGORY_LABELS[report.category] || report.category}
            </span>
            <span className="text-[var(--color-muted)] tabular-nums">
              Priority {report.priorityScore}
            </span>
          </div>
          <h2 className="text-base font-extrabold text-[var(--color-ink)] leading-snug">
            {report.address || "Pinned civic location"}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close report dossier"
          className="w-8 h-8 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-4 flex-1">
        <div className="space-y-2">
          <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--color-ink)] border-2 border-[var(--color-ink)]">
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
                className="w-full h-full object-cover wf-photo"
              />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MapPin className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
              {report.lat.toFixed(5)} N, {report.lng.toFixed(5)} E
            </span>
            <ReportStatusBadge status={report.status} size="xs" />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm text-[var(--color-ink)] leading-relaxed">
            {report.description}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            Severity {report.severity}/5, filed by {report.reporterName}
          </p>
        </div>

        {report.escalationSummary && (
          <div className="signage-well p-3.5">
            <div className="text-xs font-extrabold text-[var(--color-ink)] mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-status-resolved)] shrink-0" />
              Municipal escalation brief
            </div>
            <p className="text-xs text-[var(--color-ink-2)] leading-relaxed">
              {report.escalationSummary}
            </p>
          </div>
        )}

        {actionError && (
          <p className="text-xs font-medium text-[var(--color-danger)]">
            {actionError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={
              report.status === "resolved" || busyCorroborate || hasCorroborated
            }
            onClick={handleCorroborateClick}
            className="wf-btn wf-btn-ink wf-btn-sm flex-1"
          >
            {busyCorroborate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : hasCorroborated ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <ThumbsUp className="w-3.5 h-3.5" />
            )}
            <span className="tabular-nums">
              {hasCorroborated ? "Confirmed" : "Confirm"} (
              {report.corroborationCount || 0})
            </span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="wf-btn wf-btn-sm"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--color-status-resolved)]" />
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

        <div className="pt-3 border-t border-[var(--color-rule)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[var(--color-ink)]">
              Ward officials and escalation
            </span>
            <button
              type="button"
              onClick={handleScanWardOfficials}
              disabled={loadingWard}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--color-accent)] hover:underline cursor-pointer"
            >
              {loadingWard ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Fetching...
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" />
                  {wardInfo ? "Refresh" : "Pull officials"}
                </>
              )}
            </button>
          </div>

          {wardError && (
            <p className="text-xs text-[var(--color-danger)]">{wardError}</p>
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
              className="wf-btn wf-btn-sm w-full"
            >
              <Mail className="w-3.5 h-3.5" />
              Find ward officials to email
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--color-rule)] space-y-2.5">
          <div className="text-xs font-extrabold text-[var(--color-ink)]">
            Risk and proximity checks
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={loadingDecision}
              onClick={handleRunDecisionAudit}
              className="wf-btn wf-btn-sm w-full"
            >
              {loadingDecision ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Scale className="w-3.5 h-3.5" />
              )}
              Calibrated decision audit
            </button>
            <button
              type="button"
              disabled={loadingNearby}
              onClick={handleFindNearbyFacilities}
              className="wf-btn wf-btn-sm w-full"
            >
              {loadingNearby ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              Nearby impacted places
            </button>
          </div>

          {decisionErr && (
            <p className="text-xs text-[var(--color-danger)]">{decisionErr}</p>
          )}
          {decisionAudit && (
            <div className="signage-well p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[var(--color-muted)]">
                <span className="font-extrabold text-[var(--color-ink)]">
                  Decision audit
                </span>
                <span className="tabular-nums">
                  {decisionAudit.totalOutputTokens ?? 0} tokens
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                {decisionAudit.safetyHazard && (
                  <div className="p-2 bg-[var(--color-paper-3)] border border-[var(--color-rule)]">
                    <div className="text-[var(--color-muted)]">Safety hazard</div>
                    <div className="font-extrabold text-[var(--color-danger)] mt-0.5">
                      {Math.round(decisionAudit.safetyHazard.probability * 100)}%
                    </div>
                  </div>
                )}
                {decisionAudit.urgentEscalation && (
                  <div className="p-2 bg-[var(--color-paper-3)] border border-[var(--color-rule)]">
                    <div className="text-[var(--color-muted)]">Urgent dispatch</div>
                    <div className="font-extrabold text-[var(--color-status-resolved)] mt-0.5">
                      {Math.round(decisionAudit.urgentEscalation.probability * 100)}%
                    </div>
                  </div>
                )}
              </div>
              {decisionAudit.routingDepartment && (
                <div className="text-xs text-[var(--color-ink-2)]">
                  <span className="text-[var(--color-muted)] mr-1.5">Route:</span>
                  <span className="font-extrabold text-[var(--color-ink)]">
                    {decisionAudit.routingDepartment.choice.replace(/_/g, " ")}
                  </span>
                  {decisionAudit.severityRubric && (
                    <span className="text-[var(--color-muted)] ml-2">
                      (Rubric {decisionAudit.severityRubric.score + 1}/
                      {decisionAudit.severityRubric.maxIndex + 1})
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {nearbyErr && (
            <p className="text-xs text-[var(--color-danger)]">{nearbyErr}</p>
          )}
          {nearbyFacilities && (
            <div className="signage-well p-3 space-y-2 text-xs">
              <div className="font-extrabold text-[var(--color-ink)]">
                Nearby grounded facilities ({nearbyFacilities.places.length})
              </div>
              {nearbyFacilities.places.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {nearbyFacilities.places.slice(0, 6).map((p) => (
                    <a
                      key={p.uri}
                      href={p.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--color-paper-3)] border border-[var(--color-ink)] text-xs text-[var(--color-ink)] hover:border-[var(--color-accent)] transition-colors"
                    >
                      <span className="max-w-[160px] truncate">{p.title}</span>
                      <ExternalLink className="w-3 h-3 text-[var(--color-accent)] shrink-0" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-[var(--color-ink-2)] line-clamp-3">
                  {nearbyFacilities.markdown}
                </p>
              )}
            </div>
          )}
        </div>

        {canModifyStatus && (
          <div className="space-y-2 pt-3 border-t border-[var(--color-rule)]">
            <span className="text-xs font-extrabold text-[var(--color-ink)] block">
              Update case status
            </span>
            <div className="grid grid-cols-2 gap-1.5">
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
                    className={`py-2 px-2.5 text-xs font-extrabold border-2 transition-[background-color,border-color,color,transform] duration-200 active:translate-y-[1px] cursor-pointer disabled:opacity-55 inline-flex items-center justify-center gap-1.5 ${
                      isActive
                        ? spec.activeButton
                        : "bg-[var(--color-paper-3)] border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                    }`}
                  >
                    {isActive && spec.isLivePulse && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-current animate-status-breathe shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{STATUS_LABELS[st]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {report.resolutionPhotoUrl && (
          <div className="p-3 bg-[var(--color-status-resolved-soft)] border-2 border-[var(--color-status-resolved)] space-y-2">
            <div className="text-xs font-extrabold text-[var(--color-status-resolved)] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              After-repair verification proof
            </div>
            <img
              src={report.resolutionPhotoUrl}
              alt="Resolved civic repair proof"
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover border border-[var(--color-status-resolved)] wf-photo"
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
