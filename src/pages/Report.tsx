import React, { useState, useRef, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { motion } from "motion/react";
import {
  Camera,
  Video,
  Mic,
  Square,
  Sparkles,
  MapPin,
  Crosshair,
  Send,
  Loader2,
  X,
  CheckCircle2,
  Mail,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { PlacesAutocomplete } from "../components/PlacesAutocomplete";
import { WardDirectoryPanel } from "../components/WardDirectoryPanel";
import { ComplaintEmailModal } from "../components/ComplaintEmailModal";
import { CivicCategory, MunicipalityInfo } from "../types/civic";
import { CATEGORY_LABELS } from "../data/showcaseData";

interface ReportProps {
  user: any;
  isDemoMode: boolean;
  mapsApiKey: string;
}

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };

const CATEGORIES: { id: CivicCategory; label: string }[] = [
  { id: "pothole", label: "Pothole" },
  { id: "water_leak", label: "Water Leak" },
  { id: "streetlight", label: "Streetlight" },
  { id: "garbage", label: "Sanitation" },
  { id: "road_damage", label: "Road Surface" },
  { id: "other", label: "Other Hazard" },
];

function MapCameraSync({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
    }
  }, [map, center.lat, center.lng]);
  return null;
}

export function Report({ user, mapsApiKey }: ReportProps) {
  const [searchParams] = useSearchParams();
  const { reports, addReport, corroborateReport } = useCivicData();
  const geocodingLib = useMapsLibrary("geocoding");

  const initialCat =
    (searchParams.get("category") as CivicCategory) || "pothole";
  const initialAddress =
    searchParams.get("address") ||
    "Cubbon Park Perimeter, Bengaluru, Karnataka";
  const initialDesc = searchParams.get("desc") || "";

  const [category, setCategory] = useState<CivicCategory>(
    CATEGORIES.some((c) => c.id === initialCat) ? initialCat : "pothole"
  );
  const [description, setDescription] = useState(initialDesc);
  const [address, setAddress] = useState(initialAddress);
  const [coords, setCoords] = useState(DEFAULT_CENTER);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [uploadedMedia, setUploadedMedia] = useState<{
    mediaUrl: string;
    mediaType: "image" | "video" | "none";
    mimeType: string | null;
  } | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | "none">(
    "none"
  );
  const [estimatedSeverity, setEstimatedSeverity] = useState<number>(3);

  const [analyzingMedia, setAnalyzingMedia] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [findingAuthority, setFindingAuthority] = useState(false);
  const [municipalityInfo, setMunicipalityInfo] =
    useState<MunicipalityInfo | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    id: string;
    isDuplicate: boolean;
    category: string;
    severity: number;
    priorityScore: number;
    escalationSummary: string;
    photoUrl?: string;
    municipalityInfo?: MunicipalityInfo | null;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const paramCat = searchParams.get("category") as CivicCategory | null;
    const paramAddr = searchParams.get("address");
    const paramDesc = searchParams.get("desc");
    if (paramCat && CATEGORIES.some((c) => c.id === paramCat)) {
      setCategory(paramCat);
    }
    if (paramAddr) {
      setAddress(paramAddr);
    }
    if (paramDesc) {
      setDescription(paramDesc);
    }
  }, [searchParams]);

  useEffect(() => {
    return () => {
      if (mediaPreview && mediaPreview.startsWith("blob:")) {
        URL.revokeObjectURL(mediaPreview);
      }
    };
  }, [mediaPreview]);

  const reverseGeocode = async (lat: number, lng: number) => {
    if (geocodingLib) {
      try {
        const geocoder = new geocodingLib.Geocoder();
        const response = await geocoder.geocode({ location: { lat, lng } });
        const formatted = response.results?.[0]?.formatted_address;
        if (formatted) {
          setAddress(formatted);
          return;
        }
      } catch (err) {
        const msg = String(err ?? "");
        if (
          msg.includes("OVER_QUERY_LIMIT") ||
          msg.includes("RESOURCE_EXHAUSTED") ||
          msg.includes("QuotaExceeded")
        ) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
          return;
        }
      }
    }

    try {
      const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        return;
      }
      const data = await res.json();
      if (data.formattedAddress) {
        setAddress(data.formattedAddress);
      }
    } catch {
      // keep current address
    }
  };

  const uploadMediaIfNeeded = async (file: File) => {
    const fd = new FormData();
    fd.append("media", file);
    const upRes = await fetch("/api/upload-media", {
      method: "POST",
      body: fd,
    });
    const upData = await upRes.json().catch(() => ({}));
    if (!upRes.ok) {
      throw new Error(upData.error || "Media upload failed");
    }
    const result = {
      mediaUrl: upData.mediaUrl as string,
      mediaType: upData.mediaType as "image" | "video" | "none",
      mimeType: (upData.mimeType || file.type || null) as string | null,
    };
    setUploadedMedia(result);
    return result;
  };

  const handleMediaChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    if (mediaPreview && mediaPreview.startsWith("blob:")) {
      URL.revokeObjectURL(mediaPreview);
    }

    const isVideo = file.type.startsWith("video/");
    setMediaFile(file);
    setUploadedMedia(null);
    setMediaKind(isVideo ? "video" : "image");
    setMediaPreview(URL.createObjectURL(file));

    setAnalyzingMedia(true);
    try {
      // Upload photo to server right away so it's attachable in Gmail dispatch too
      const uploadPromise = uploadMediaIfNeeded(file).catch((err) => {
        console.warn("Initial media upload warning:", err);
        return null;
      });

      const formData = new FormData();
      formData.append("media", file);
      const analyzePromise = fetch("/api/analyze-media", {
        method: "POST",
        body: formData,
      });

      const [, res] = await Promise.all([uploadPromise, analyzePromise]);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.description) {
          setDescription((prev) =>
            prev.trim()
              ? `${prev.trim()} ${data.description}`
              : data.description
          );
        }
        if (data.category && CATEGORIES.some((c) => c.id === data.category)) {
          setCategory(data.category);
        }
        if (typeof data.severity === "number") {
          setEstimatedSeverity(data.severity);
        }
      } else if (data.error) {
        setErrorMsg(data.error);
      }
    } catch (err) {
      console.warn("Media analysis warning:", err);
    } finally {
      setAnalyzingMedia(false);
    }
  };

  const toggleVoiceRecording = async () => {
    setErrorMsg(null);
    setVoiceNotice(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, "voice-report.webm");
          const res = await fetch("/api/transcribe-audio", {
            method: "POST",
            body: fd,
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            if (data.transcript) {
              setDescription((prev) =>
                prev.trim()
                  ? `${prev.trim()} ${data.transcript}`
                  : data.transcript
              );
            }
            if (
              data.category &&
              CATEGORIES.some((c) => c.id === data.category)
            ) {
              setCategory(data.category);
            }
            if (typeof data.severity === "number") {
              setEstimatedSeverity(data.severity);
            }
            if (data.landmarkHint && data.landmarkHint.length > 3) {
              setAddress(data.landmarkHint);
            }
            setVoiceNotice(
              `Transcribed (${data.detectedLanguage || "Voice"}) · Categorized as ${
                CATEGORY_LABELS[data.category] || "Civic Hazard"
              }`
            );
          } else {
            setErrorMsg(
              data.error ||
                "Could not transcribe voice note. Please type your description."
            );
          }
        } catch {
          setErrorMsg("Voice transcription request failed.");
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg(
        "Microphone permission is required for multilingual voice dictation."
      );
    }
  };

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Geolocation is not supported in this browser.");
      return;
    }
    setLocatingGps(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(next);
        await reverseGeocode(next.lat, next.lng);
        setLocatingGps(false);
      },
      () => {
        setErrorMsg(
          "Location access denied. Click directly on the map or search an address."
        );
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const fetchWardHierarchy = async (): Promise<MunicipalityInfo | null> => {
    setFindingAuthority(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/find-municipality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: coords.lat,
          lng: coords.lng,
          address,
          category,
          description,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Could not retrieve ward officers and municipal contacts."
        );
      }
      setMunicipalityInfo(data as MunicipalityInfo);
      return data as MunicipalityInfo;
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "Could not retrieve ward officers and municipal contacts."
      );
      return null;
    } finally {
      setFindingAuthority(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && !mediaFile) {
      setErrorMsg(
        "Please provide a description, voice note, photo, or video clip."
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      let uploadedUrl = uploadedMedia?.mediaUrl || "";
      let uploadedType: "image" | "video" | "none" =
        uploadedMedia?.mediaType || "none";
      let uploadedMime: string | null = uploadedMedia?.mimeType || null;

      if (mediaFile && !uploadedUrl) {
        const up = await uploadMediaIfNeeded(mediaFile);
        uploadedUrl = up.mediaUrl;
        uploadedType = up.mediaType;
        uploadedMime = up.mimeType;
      }

      // Run Gemini Triage & Ward Officer Hierarchy lookup together if not already fetched
      const triagePromise = fetch("/api/triage-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description:
            description.trim() || `Reported ${category} at ${address}`,
          lat: coords.lat,
          lng: coords.lng,
          address,
          preferredCategory: category,
          mediaUrl: uploadedUrl || null,
          mimeType: uploadedMime,
          existingReports: reports.map((r) => ({
            id: r.id,
            category: r.category,
            status: r.status,
            lat: r.lat,
            lng: r.lng,
            corroborationCount: r.corroborationCount,
          })),
        }),
      });

      const wardPromise = municipalityInfo
        ? Promise.resolve(municipalityInfo)
        : fetchWardHierarchy();

      const [triageRes, resolvedWardInfo] = await Promise.all([
        triagePromise,
        wardPromise,
      ]);

      const triage = await triageRes.json().catch(() => ({}));
      if (!triageRes.ok) {
        throw new Error(triage.error || "AI triage request failed");
      }

      if (triage.isDuplicate && triage.duplicateId) {
        await corroborateReport(
          triage.duplicateId,
          user?.displayName || "Citizen",
          user?.uid
        );
        setReceipt({
          id: triage.duplicateId,
          isDuplicate: true,
          category: triage.category,
          severity: triage.severity,
          priorityScore: triage.priorityScore,
          escalationSummary:
            "Matched an open civic ticket within 150 meters — your submission boosted its verification priority.",
          photoUrl: uploadedUrl,
          municipalityInfo: resolvedWardInfo,
        });
      } else {
        const newId = await addReport({
          description: description.trim() || triage.summary,
          category: triage.category,
          severity: triage.severity,
          status: "open",
          lat: coords.lat,
          lng: coords.lng,
          address,
          photoUrl: uploadedUrl,
          mediaType: uploadedType,
          reporterId: user?.uid || "guest",
          reporterName: user?.displayName || "Citizen",
          priorityScore: triage.priorityScore,
          escalationSummary: triage.escalationSummary,
          corroborationCount: 1,
          municipalityInfo: resolvedWardInfo,
        });
        setReceipt({
          id: newId,
          isDuplicate: false,
          category: triage.category,
          severity: triage.severity,
          priorityScore: triage.priorityScore,
          escalationSummary: triage.escalationSummary,
          photoUrl: uploadedUrl,
          municipalityInfo: resolvedWardInfo,
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to submit civic report.");
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    const activeWard = receipt.municipalityInfo || municipalityInfo;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="gallery-surface overflow-hidden"
        >
          <div className="px-6 sm:px-8 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[var(--color-status-resolved)]">
              {receipt.isDuplicate
                ? "Corroboration logged"
                : "Field ticket issued"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-status-resolved)]">
              <CheckCircle2 className="w-4 h-4" />
              Verified
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
              {receipt.isDuplicate
                ? "Existing case priority boosted"
                : "Your civic report is live"}
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-3 border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)] text-xs">
              <div className="p-4">
                <div className="text-[var(--color-muted)]">Category</div>
                <div className="text-sm font-extrabold text-[var(--color-ink)] mt-1">
                  {CATEGORY_LABELS[receipt.category] || receipt.category}
                </div>
              </div>
              <div className="p-4 border-t-2 sm:border-t-0 sm:border-l-2 border-[var(--color-ink)]">
                <div className="text-[var(--color-muted)]">Severity</div>
                <div className="text-sm font-extrabold text-[var(--color-danger)] mt-1 tabular-nums">
                  {receipt.severity} / 5
                </div>
              </div>
              <div className="p-4 border-t-2 sm:border-t-0 sm:border-l-2 border-[var(--color-ink)]">
                <div className="text-[var(--color-muted)]">Priority</div>
                <div className="text-sm font-extrabold text-[var(--color-status-resolved)] mt-1 tabular-nums">
                  {receipt.priorityScore} pts
                </div>
              </div>
            </div>

            <div className="signage-well p-4">
              <p className="text-xs font-extrabold text-[var(--color-ink)] mb-1">
                Escalation brief
              </p>
              <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
                {receipt.escalationSummary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {activeWard && (
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  className="wf-btn wf-btn-primary wf-btn-sm"
                >
                  <Mail className="w-4 h-4" />
                  Email ward officials via Gmail
                </button>
              )}

              <Link
                to={`/map?reportId=${receipt.id}`}
                className="wf-btn wf-btn-ink wf-btn-sm"
              >
                Inspect on live map
              </Link>

              <button
                type="button"
                onClick={() => {
                  setReceipt(null);
                  setDescription("");
                  setMediaFile(null);
                  setMediaPreview(null);
                  setUploadedMedia(null);
                  setMediaKind("none");
                  setMunicipalityInfo(null);
                }}
                className="wf-btn wf-btn-sm"
              >
                File another report
              </button>
            </div>

            {activeWard && (
              <WardDirectoryPanel
                info={activeWard}
                onOpenEmailModal={() => setEmailModalOpen(true)}
                hasPhoto={Boolean(receipt.photoUrl || mediaPreview)}
              />
            )}
          </div>
        </motion.div>

        {activeWard && (
          <ComplaintEmailModal
            open={emailModalOpen}
            onClose={() => setEmailModalOpen(false)}
            municipalityInfo={activeWard}
            address={address}
            lat={coords.lat}
            lng={coords.lng}
            category={receipt.category}
            severity={receipt.severity}
            description={description || receipt.escalationSummary}
            mediaUrl={receipt.photoUrl || uploadedMedia?.mediaUrl}
            mediaPreview={mediaPreview}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)]">
        <div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">
            File a civic issue dossier
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-2">
            Attach a street photo or voice note, pin the exact GPS spot, and prepare direct ward dispatch.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-sm text-[var(--color-danger)]">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-6 space-y-6">
          <div className="gallery-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[var(--color-ink)]">
                01. Visual evidence (photo or video)
              </h2>
              {analyzingMedia && (
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-accent)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing media...
                </span>
              )}
            </div>

            {mediaPreview ? (
              <div className="relative overflow-hidden border-2 border-[var(--color-ink)] bg-[var(--color-ink)]">
                {mediaKind === "video" ? (
                  <video
                    src={mediaPreview}
                    controls
                    className="w-full max-h-72 object-contain"
                  />
                ) : (
                  <img
                    src={mediaPreview}
                    alt="Uploaded civic evidence preview"
                    className="w-full max-h-72 object-cover wf-photo"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaFile(null);
                    setMediaPreview(null);
                    setUploadedMedia(null);
                    setMediaKind("none");
                  }}
                  aria-label="Remove uploaded media"
                  className="absolute top-3 right-3 w-8 h-8 border-2 border-[var(--color-paper)] bg-[var(--color-ink)] text-[var(--color-paper)] hover:bg-[var(--color-danger)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-[var(--color-ink)] hover:border-[var(--color-accent)] bg-[var(--color-paper-2)] transition-colors cursor-pointer text-center">
                <div className="flex items-center gap-3 text-[var(--color-ink)]">
                  <Camera className="w-7 h-7" />
                  <Video className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[var(--color-ink)]">
                    Upload a street photograph or short video clip
                  </p>
                  <p className="text-xs text-[var(--color-muted)] mt-1">
                    Auto-drafts the field report and attaches your photo when emailing ward officials
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleMediaChange}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          <div className="gallery-surface p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--color-ink)]">
                  02. Details and multilingual voice intake
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Speak in English, Hindi, Kannada, Tamil, Telugu, or Marathi
                </p>
              </div>

              <button
                type="button"
                onClick={toggleVoiceRecording}
                disabled={transcribing}
                className={`wf-btn wf-btn-sm ${
                  recording ? "wf-btn-primary" : ""
                }`}
              >
                {transcribing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Transcribing...
                  </>
                ) : recording ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    Stop recording
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Speak report
                  </>
                )}
              </button>
            </div>

            {voiceNotice && (
              <p className="text-xs font-extrabold text-[var(--color-status-resolved)]">
                {voiceNotice}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3 py-2.5 text-xs font-extrabold border-2 transition-colors duration-100 cursor-pointer ${
                    category === c.id
                      ? "bg-[var(--color-ink)] text-[var(--color-paper)] border-[var(--color-ink)]"
                      : "bg-[var(--color-paper-3)] border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="issue-desc"
                className="block text-xs font-extrabold text-[var(--color-ink)] mb-1.5"
              >
                Field description
              </label>
              <textarea
                id="issue-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the hazard, affected lane or landmark, and any immediate risk..."
                className="wf-input text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="wf-btn wf-btn-primary w-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Filing ticket and resolving ward officers...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Submit report and prepare ward dispatch
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="gallery-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[var(--color-ink)]">
                03. Pin exact location
              </h2>
              <button
                type="button"
                onClick={handleLocateGps}
                disabled={locatingGps}
                className="wf-btn wf-btn-sm"
              >
                {locatingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                Use my GPS
              </button>
            </div>

            <PlacesAutocomplete
              value={address}
              onChange={setAddress}
              onPlaceSelect={(place) => {
                setAddress(place.address);
                setCoords({ lat: place.lat, lng: place.lng });
              }}
              placeholder="Search street address or landmark..."
            />

            <div className="h-64 w-full overflow-hidden border-2 border-[var(--color-ink)] bg-[var(--color-paper-2)]">
              {mapsApiKey ? (
                <GoogleMap
                  defaultCenter={DEFAULT_CENTER}
                  defaultZoom={14}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                  gestureHandling="greedy"
                  onClick={(ev) => {
                    const latLng = ev.detail?.latLng;
                    if (latLng) {
                      setCoords({ lat: latLng.lat, lng: latLng.lng });
                      reverseGeocode(latLng.lat, latLng.lng);
                    }
                  }}
                >
                  <MapCameraSync center={coords} />
                  <AdvancedMarker
                    position={coords}
                    draggable
                    onDragEnd={(ev) => {
                      const pos = ev.latLng;
                      if (pos) {
                        const lat =
                          typeof pos.lat === "function"
                            ? pos.lat()
                            : (pos as any).lat;
                        const lng =
                          typeof pos.lng === "function"
                            ? pos.lng()
                            : (pos as any).lng;
                        setCoords({ lat, lng });
                        reverseGeocode(lat, lng);
                      }
                    }}
                  >
                    <Pin
                      background="#2B56E8"
                      borderColor="#EFF1F5"
                      glyphColor="#EFF1F5"
                    />
                  </AdvancedMarker>
                </GoogleMap>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[var(--color-muted)]">
                  Google Maps key loading...
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                Tap map or drag pin to refine spot
              </span>
              <span className="tabular-nums font-medium text-[var(--color-ink)]">
                {coords.lat.toFixed(5)} N, {coords.lng.toFixed(5)} E
              </span>
            </div>
          </div>

          <div className="gallery-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--color-ink)]">
                  04. Ward hierarchy and responsible officials
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-1">
                  Looks up Ward Councillor, Roads, Water, Lighting, Sanitation, and Commissioner contacts
                </p>
              </div>
              <button
                type="button"
                onClick={fetchWardHierarchy}
                disabled={findingAuthority}
                className="wf-btn wf-btn-ink wf-btn-sm"
              >
                {findingAuthority ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Scanning directory...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Find ward officials
                  </>
                )}
              </button>
            </div>

            {municipalityInfo ? (
              <WardDirectoryPanel
                info={municipalityInfo}
                onOpenEmailModal={() => setEmailModalOpen(true)}
                hasPhoto={Boolean(uploadedMedia?.mediaUrl || mediaPreview)}
              />
            ) : (
              <p className="text-xs text-[var(--color-ink-2)] leading-relaxed">
                Select &ldquo;Find ward officials&rdquo; to pull the exact ward
                number, Councillor/Corporator, Roads and Water engineers,
                Sanitation officers, and official emails so you can send your
                complaint with attached street photos via Gmail.
              </p>
            )}
          </div>
        </div>
      </form>

      {municipalityInfo && (
        <ComplaintEmailModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          municipalityInfo={municipalityInfo}
          address={address}
          lat={coords.lat}
          lng={coords.lng}
          category={category}
          severity={estimatedSeverity}
          description={description || `Civic issue reported at ${address}`}
          mediaUrl={uploadedMedia?.mediaUrl}
          mediaPreview={mediaPreview}
        />
      )}
    </div>
  );
}
