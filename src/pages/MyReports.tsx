import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  Trash2,
  MapPin,
  Upload,
  Loader2,
  X,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import {
  CATEGORY_LABELS,
  CIVIC_IMAGES,
} from "../data/showcaseData";
import { ReportStatusBadge } from "../components/ReportStatusBadge";

interface MyReportsProps {
  user: any;
}

export function MyReports({ user }: MyReportsProps) {
  const { reports, updateReportStatus, removeReport } = useCivicData();
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const myReports = reports.filter(
    (r) => r.reporterId === user?.uid || user?.uid === "demo-citizen-admin"
  );

  const handleResolutionUpload = async (
    reportId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResolvingId(reportId);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("media", file);
      const res = await fetch("/api/upload-media", {
        method: "POST",
        body: fd,
      });
      const uploaded = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          uploaded.error || "Could not upload verification proof."
        );
      }
      await updateReportStatus(
        reportId,
        {
          status: "resolved",
          resolutionPhotoUrl: uploaded.mediaUrl,
          resolutionMediaType: uploaded.mediaType,
        },
        user?.displayName || "Citizen",
        user?.uid
      );
      setFeedback("Case marked resolved with photographic verification proof.");
    } catch (err: any) {
      setFeedback(
        err?.message || "Could not upload verification proof. Please try again."
      );
    } finally {
      e.target.value = "";
      setResolvingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)]">
        <div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">
            My filed dispatches
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-2">
            Track repair status, upload after-repair proof, and manage your submitted reports.
          </p>
        </div>
        <Link to="/report" className="wf-btn wf-btn-primary wf-btn-sm">
          <Camera className="w-4 h-4" />
          File new report
        </Link>
      </div>

      {feedback && (
        <div className="signage-well px-4 py-3 text-sm text-[var(--color-ink)] flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {myReports.length === 0 ? (
        <div className="gallery-surface p-10 text-center space-y-4">
          <h2 className="text-2xl font-extrabold text-[var(--color-ink)]">
            Your civic ledger is currently empty
          </h2>
          <p className="text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
            Document a pothole, water leak, or broken streetlight to begin
            tracking municipal repairs.
          </p>
          <Link to="/report" className="wf-btn wf-btn-primary">
            <Camera className="w-4 h-4" />
            File your first report
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {myReports.map((rep) => (
            <article
              key={rep.id}
              className="gallery-surface wf-card-hover overflow-hidden flex flex-col justify-between group"
            >
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-extrabold text-[var(--color-muted)]">
                      {CATEGORY_LABELS[rep.category]} (Priority {rep.priorityScore})
                    </span>
                    <h2 className="text-lg font-extrabold text-[var(--color-ink)] mt-1 leading-snug">
                      {rep.address}
                    </h2>
                  </div>
                  <ReportStatusBadge status={rep.status} size="sm" />
                </div>

                <div
                  className={`grid gap-3 ${
                    rep.resolutionPhotoUrl ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--color-muted)]">
                      Filed evidence
                    </span>
                    <div className="aspect-[16/10] overflow-hidden bg-[var(--color-ink)] border-2 border-[var(--color-ink)]">
                      {rep.mediaType === "video" && rep.photoUrl ? (
                        <video
                          src={rep.photoUrl}
                          controls
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxSrc(rep.photoUrl || CIVIC_IMAGES.pothole)
                          }
                          aria-label={`Inspect photo for ${rep.address}`}
                          className="w-full h-full block cursor-zoom-in overflow-hidden"
                        >
                          <img
                            src={rep.photoUrl || CIVIC_IMAGES.pothole}
                            alt={rep.address}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover wf-photo wf-photo-zoom"
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {rep.resolutionPhotoUrl && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-extrabold text-[var(--color-status-resolved)]">
                        After-repair proof
                      </span>
                      <button
                        type="button"
                        onClick={() => setLightboxSrc(rep.resolutionPhotoUrl!)}
                        aria-label={`Inspect repair proof for ${rep.address}`}
                        className="aspect-[16/10] w-full overflow-hidden border-2 border-[var(--color-status-resolved)] block cursor-zoom-in"
                      >
                        <img
                          src={rep.resolutionPhotoUrl}
                          alt="Resolved repair proof"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover wf-photo wf-photo-zoom"
                        />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
                  {rep.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    {rep.lat.toFixed(4)} N, {rep.lng.toFixed(4)} E
                  </span>
                  <span>
                    {rep.corroborationCount || 0} confirmations
                  </span>
                </div>
              </div>

              <div className="px-5 sm:px-6 py-3.5 border-t-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {rep.status !== "resolved" && (
                    <label className="wf-btn wf-btn-ink wf-btn-sm">
                      {resolvingId === rep.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          Upload fix proof
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={(e) => handleResolutionUpload(rep.id, e)}
                        className="sr-only"
                      />
                    </label>
                  )}

                  {rep.status === "resolved" && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-status-resolved)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified complete
                    </span>
                  )}

                  {confirmDeleteId === rep.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await removeReport(rep.id);
                            setFeedback("Report removed from your archive.");
                          } catch (err: any) {
                            setFeedback(
                              err?.message ||
                                "Could not remove report right now."
                            );
                          } finally {
                            setConfirmDeleteId(null);
                          }
                        }}
                        className="wf-btn wf-btn-danger wf-btn-sm"
                      >
                        Confirm remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(rep.id)}
                      aria-label={`Delete report at ${rep.address}`}
                      className="w-8 h-8 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <Link
                  to={`/map?reportId=${rep.id}`}
                  className="text-xs font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)] transition-colors"
                >
                  Open on map
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Close image preview"
            className="absolute top-5 right-5 w-10 h-10 border-2 border-[var(--color-paper)] bg-[var(--color-ink)] text-[var(--color-paper)] hover:bg-[var(--color-accent)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full civic evidence view"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] border-2 border-[var(--color-paper)] shadow-[var(--shadow-float)]"
          />
        </div>
      )}
    </div>
  );
}
