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
  ArrowUpRight,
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
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="gallery-surface rounded-2xl overflow-hidden"
        >
          <div className="px-8 py-4 border-b editorial-rule flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#145e42] dark:text-emerald-400">
              {receipt.isDuplicate
                ? "Corroboration Logged"
                : "Field Ticket Issued"}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#145e42] dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Verified
            </span>
          </div>

          <div className="p-8 space-y-6">
            <h1 className="font-serif text-3xl font-medium text-[#111315] dark:text-[#f4f2ec]">
              {receipt.isDuplicate
                ? "Existing Case Priority Boosted"
                : "Your Civic Report is Live"}
            </h1>

            <div className="grid grid-cols-3 border-y editorial-rule divide-x divide-stone-900/10 dark:divide-white/10 font-mono text-xs">
              <div className="py-4 pr-4">
                <div className="text-stone-500 dark:text-stone-400">Category</div>
                <div className="text-sm font-semibold text-[#111315] dark:text-[#f4f2ec] mt-1">
                  {CATEGORY_LABELS[receipt.category] || receipt.category}
                </div>
              </div>
              <div className="py-4 px-4">
                <div className="text-stone-500 dark:text-stone-400">Severity</div>
                <div className="text-sm font-semibold text-[#d94126] mt-1 tabular-nums">
                  {receipt.severity} / 5
                </div>
              </div>
              <div className="py-4 pl-4">
                <div className="text-stone-500 dark:text-stone-400">Priority</div>
                <div className="text-sm font-semibold text-[#145e42] dark:text-emerald-400 mt-1 tabular-nums">
                  {receipt.priorityScore} pts
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule">
              <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold mb-1">
                Gemini Escalation Brief
              </p>
              <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                {receipt.escalationSummary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {activeWard && (
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#d94126] hover:bg-[#b8321b] text-white text-xs font-mono font-medium transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  Email Ward Officials + Photo via Gmail
                </button>
              )}

              <Link
                to={`/map?reportId=${receipt.id}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] text-white text-xs font-mono font-medium transition-colors"
              >
                Inspect on Live Map
                <ArrowUpRight className="w-4 h-4" />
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
                className="px-5 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white transition-colors cursor-pointer"
              >
                File Another Report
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
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b editorial-rule">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400 mb-2">
            Multimodal Field Intake &amp; Direct Ward Dispatch
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#111315] dark:text-[#f4f2ec]">
            File a Civic Issue Dossier
          </h1>
        </div>
        <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
          Photo · Video · Multilingual Voice · Gmail to Ward Officials
        </span>
      </div>

      {errorMsg && (
        <div className="gallery-surface rounded-xl p-4 text-sm text-[#d94126] border-[#d94126]/35">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="gallery-surface rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] dark:text-[#f4f2ec]">
                01 · Visual Evidence (Photo or Video)
              </div>
              {analyzingMedia && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#d94126] font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Gemini Analyzing...
                </span>
              )}
            </div>

            {mediaPreview ? (
              <div className="relative rounded-xl overflow-hidden border editorial-rule bg-stone-950">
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
                    className="w-full max-h-72 object-cover"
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
                  className="absolute top-3 right-3 p-1.5 rounded-full bg-black/70 text-white hover:bg-[#d94126] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-dashed border-stone-900/20 dark:border-white/20 hover:border-[#d94126] bg-stone-900/[0.02] dark:bg-white/[0.02] transition-colors cursor-pointer text-center">
                <div className="flex items-center gap-3 text-stone-700 dark:text-stone-300">
                  <Camera className="w-7 h-7" />
                  <Video className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#111315] dark:text-[#f4f2ec]">
                    Upload a street photograph or short video clip
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Gemini auto-drafts the report &amp; attaches your photo
                    directly when emailing ward officials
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

          <div className="gallery-surface rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] dark:text-[#f4f2ec]">
                  02 · Details &amp; Multilingual Voice Intake
                </div>
                <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400 mt-0.5">
                  Speak in English, Hindi, Kannada, Tamil, Telugu, or Marathi
                </p>
              </div>

              <button
                type="button"
                onClick={toggleVoiceRecording}
                disabled={transcribing}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono font-medium transition-colors cursor-pointer ${
                  recording
                    ? "bg-[#d94126] text-white"
                    : "border border-stone-900/15 dark:border-white/15 text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white"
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
                    Stop Recording
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#d94126]" />
                    Speak Report
                  </>
                )}
              </button>
            </div>

            {voiceNotice && (
              <p className="text-xs font-mono text-[#145e42] dark:text-emerald-400">
                {voiceNotice}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-mono font-medium border transition-colors cursor-pointer ${
                    category === c.id
                      ? "bg-[#111315] text-white border-[#111315] dark:bg-[#f4f2ec] dark:text-[#111315] dark:border-[#f4f2ec]"
                      : "bg-transparent border-stone-900/12 dark:border-white/12 text-stone-700 dark:text-stone-300 hover:border-stone-900 dark:hover:border-white"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="issue-desc"
                className="block font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5"
              >
                Field Description
              </label>
              <textarea
                id="issue-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the hazard, affected lane or landmark, and any immediate risk..."
                className="w-full rounded-xl p-3.5 bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-sm text-[#111315] dark:text-[#f4f2ec] placeholder:text-stone-400 focus:outline-none focus:border-[#d94126]"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.99 }}
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white font-mono font-medium text-xs shadow-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Filing Ticket &amp; Resolving Ward Officers...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Submit Report &amp; Prepare Ward Dispatch
                </>
              )}
            </motion.button>
          </div>
        </div>

        {/* Right Column: Live Map Picker + Full Ward & Officer Hierarchy */}
        <div className="lg:col-span-6 space-y-6">
          <div className="gallery-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] dark:text-[#f4f2ec]">
                03 · Pin Exact Location
              </div>
              <button
                type="button"
                onClick={handleLocateGps}
                disabled={locatingGps}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white transition-colors cursor-pointer"
              >
                {locatingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 text-[#d94126]" />
                )}
                Use My GPS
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

            <div className="h-64 w-full rounded-xl overflow-hidden border editorial-rule bg-stone-200 dark:bg-stone-900">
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
                      background="#d94126"
                      borderColor="#f6f4ef"
                      glyphColor="#f6f4ef"
                    />
                  </AdvancedMarker>
                </GoogleMap>
              ) : (
                <div className="h-full flex items-center justify-center text-xs font-mono text-stone-500">
                  Google Maps key loading...
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-stone-500 dark:text-stone-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#d94126]" />
                Tap map or drag pin to refine spot
              </span>
              <span className="tabular-nums">
                {coords.lat.toFixed(5)}°, {coords.lng.toFixed(5)}°
              </span>
            </div>
          </div>

          {/* 04 · Complete Ward Hierarchy & Direct Gmail Dispatch */}
          <div className="gallery-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] dark:text-[#f4f2ec]">
                  04 · Ward Hierarchy &amp; Responsible Officials
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  Pulls Ward Councillor, Roads, Water, Lighting, Sanitation &amp;
                  Commissioner contacts via Google Search
                </p>
              </div>
              <button
                type="button"
                onClick={fetchWardHierarchy}
                disabled={findingAuthority}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#145e42] hover:bg-[#197452] text-white text-xs font-mono font-medium transition-colors disabled:opacity-60 cursor-pointer"
              >
                {findingAuthority ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Scanning Ward Directory...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Find Ward Officials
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
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                Click &ldquo;Find Ward Officials&rdquo; to pull the exact Ward
                number, Councillor/Corporator, Roads &amp; Water engineers,
                Sanitation officers, and official emails—then send your
                complaint with attached street photos directly via Gmail.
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
