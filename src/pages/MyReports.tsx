import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  Camera,
  CheckCircle2,
  Trash2,
  MapPin,
  ArrowUpRight,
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
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b editorial-rule">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400 mb-2">
            Personal Field Archive
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#111315] dark:text-[#f4f2ec]">
            My Filed Dispatches
          </h1>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white text-xs font-mono font-medium transition-colors"
        >
          <Camera className="w-4 h-4" />
          File New Report
        </Link>
      </div>

      {feedback && (
        <div className="gallery-surface rounded-xl px-4 py-3 text-sm text-[#111315] dark:text-[#f4f2ec] flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-stone-500 hover:text-[#111315] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {myReports.length === 0 ? (
        <div className="gallery-surface rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-serif text-2xl font-medium text-[#111315] dark:text-[#f4f2ec]">
            Your civic ledger is currently empty
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-300 max-w-md mx-auto">
            Document a pothole, water leak, or broken streetlight to begin
            tracking municipal repairs.
          </p>
          <Link
            to="/report"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] text-white text-xs font-mono font-medium transition-colors"
          >
            <Camera className="w-4 h-4" />
            File Your First Report
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {myReports.map((rep, idx) => (
            <motion.article
              key={rep.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="gallery-surface rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      {CATEGORY_LABELS[rep.category]} · Priority{" "}
                      {rep.priorityScore}
                    </span>
                    <h2 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec] mt-1">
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
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-stone-500 dark:text-stone-400">
                      Filed Evidence
                    </span>
                    <div className="aspect-[16/10] rounded-xl overflow-hidden bg-stone-950 border editorial-rule">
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
                          className="w-full h-full block cursor-zoom-in"
                        >
                          <img
                            src={rep.photoUrl || CIVIC_IMAGES.pothole}
                            alt={rep.address}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {rep.resolutionPhotoUrl && (
                    <div className="space-y-1">
                      <span className="font-mono text-[10px] uppercase text-[#145e42] dark:text-emerald-400 font-semibold">
                        After-Repair Proof
                      </span>
                      <button
                        type="button"
                        onClick={() => setLightboxSrc(rep.resolutionPhotoUrl!)}
                        className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-[#145e42]/35 block cursor-zoom-in"
                      >
                        <img
                          src={rep.resolutionPhotoUrl}
                          alt="Resolved repair proof"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                  {rep.description}
                </p>

                <div className="flex items-center gap-2 text-xs font-mono text-stone-500 dark:text-stone-400">
                  <MapPin className="w-3.5 h-3.5 text-[#d94126]" />
                  <span className="tabular-nums">
                    {rep.lat.toFixed(4)}°, {rep.lng.toFixed(4)}°
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">
                    {rep.corroborationCount || 0} confirmations
                  </span>
                </div>
              </div>

              <div className="px-5 sm:px-6 py-3.5 border-t editorial-rule flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {rep.status !== "resolved" && (
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#145e42] hover:bg-[#197452] text-white text-xs font-mono font-medium cursor-pointer transition-colors">
                      {resolvingId === rep.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          Upload Fix Proof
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
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#145e42] dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Complete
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
                        className="px-2.5 py-1 rounded-full bg-[#d94126] text-white text-xs font-mono font-medium cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs font-mono text-stone-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(rep.id)}
                      aria-label="Delete report"
                      className="p-1.5 rounded-lg text-stone-500 hover:text-[#d94126] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <Link
                  to={`/map?reportId=${rep.id}`}
                  className="inline-flex items-center gap-1 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] hover:text-[#d94126] transition-colors"
                >
                  Open on Map <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Close image preview"
            className="absolute top-5 right-5 p-2 rounded-full bg-white/15 text-white hover:bg-[#d94126] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full civic evidence view"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl border border-white/20"
          />
        </div>
      )}
    </div>
  );
}
