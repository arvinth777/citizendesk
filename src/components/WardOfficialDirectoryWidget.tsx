import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Crosshair,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Send,
  Share2,
  AlertCircle,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { MunicipalityContact, MunicipalityInfo } from "../types/civic";
import { ComplaintEmailModal } from "./ComplaintEmailModal";

type RoleFilter =
  | "all"
  | "councillor"
  | "roads"
  | "water"
  | "electrical"
  | "sanitation"
  | "commissioner";

type TemplateKind =
  | "scraped"
  | "pothole"
  | "water_leak"
  | "streetlight"
  | "garbage";

interface WardPreset {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

const WARD_PRESETS: WardPreset[] = [
  {
    id: "indiranagar",
    label: "Indiranagar",
    address: "100 Feet Road, Indiranagar, Bengaluru",
    lat: 12.9784,
    lng: 77.6408,
  },
  {
    id: "koramangala",
    label: "Koramangala",
    address: "80 Feet Road, Koramangala, Bengaluru",
    lat: 12.9352,
    lng: 77.6245,
  },
  {
    id: "jayanagar",
    label: "Jayanagar",
    address: "4th Block, Jayanagar, Bengaluru",
    lat: 12.9299,
    lng: 77.5838,
  },
  {
    id: "malleshwaram",
    label: "Malleshwaram",
    address: "8th Cross, Malleshwaram, Bengaluru",
    lat: 13.0031,
    lng: 77.5643,
  },
];

const ROLE_FILTER_TABS: { id: RoleFilter; label: string }[] = [
  { id: "all", label: "All officials" },
  { id: "councillor", label: "Councillors" },
  { id: "roads", label: "Roads" },
  { id: "water", label: "Water" },
  { id: "electrical", label: "Lighting" },
  { id: "sanitation", label: "Sanitation" },
  { id: "commissioner", label: "Commissioner" },
];

const TEMPLATE_OPTIONS: {
  id: TemplateKind;
  label: string;
  roleTag?: MunicipalityContact["roleTag"];
  categoryLabel: string;
}[] = [
  {
    id: "scraped",
    label: "Ward general escalation",
    categoryLabel: "Civic Infrastructure",
  },
  {
    id: "pothole",
    label: "Road and pothole repair",
    roleTag: "roads",
    categoryLabel: "Road & Pothole Hazard",
  },
  {
    id: "water_leak",
    label: "Water leak and drainage",
    roleTag: "water",
    categoryLabel: "Water Supply / Drainage",
  },
  {
    id: "streetlight",
    label: "Streetlight outage",
    roleTag: "electrical",
    categoryLabel: "Streetlight & Electrical",
  },
  {
    id: "garbage",
    label: "Waste and sanitation",
    roleTag: "sanitation",
    categoryLabel: "Solid Waste & Sanitation",
  },
];

const ROLE_LABELS: Record<string, string> = {
  councillor: "Ward councillor / representative",
  roads: "Road repair and infrastructure",
  water: "Water supply and drainage",
  electrical: "Streetlight and electrical",
  sanitation: "Solid waste and sanitation",
  commissioner: "Zonal / municipal commissioner",
  general: "Civic department",
};

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function safeHref(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function buildDirectTemplate(
  kind: TemplateKind,
  info: MunicipalityInfo,
  address: string,
  lat: number,
  lng: number,
  targetOfficer?: MunicipalityContact | null
): { subject: string; body: string } {
  const wardLine = [
    info.ward?.wardNumber,
    info.ward?.wardName,
    info.ward?.zoneName,
  ]
    .filter(Boolean)
    .join(", ");
  const municipalityName = info.municipality?.name || "Municipal Corporation";
  const addressee = targetOfficer
    ? `Dear ${targetOfficer.name || targetOfficer.designation} (${targetOfficer.department}),`
    : `Respected Ward Councillor, Assistant Executive Engineer & ${municipalityName} Officials,`;
  const gpsLine = `${lat.toFixed(5)} N, ${lng.toFixed(5)} E (https://www.google.com/maps?q=${lat.toFixed(
    5
  )},${lng.toFixed(5)})`;

  if (
    kind === "scraped" &&
    info.emailTemplate?.subject &&
    info.emailTemplate?.body &&
    !targetOfficer
  ) {
    return {
      subject: info.emailTemplate.subject,
      body: info.emailTemplate.body,
    };
  }

  const issueTextMap: Record<
    TemplateKind,
    { title: string; detail: string; action: string }
  > = {
    scraped: {
      title: "Civic Infrastructure Grievance",
      detail:
        "an urgent public infrastructure maintenance issue requiring field inspection and ward-level intervention",
      action:
        "assign the concerned Assistant Executive Engineer for site verification and share an official grievance docket number",
    },
    pothole: {
      title: "Urgent Road Surface & Pothole Repair Request",
      detail:
        "severe road surface damage and deep potholes posing an immediate accident risk to commuters, two-wheelers, and pedestrians",
      action:
        "dispatch the Roads & Infrastructure patching crew and confirm the repair schedule",
    },
    water_leak: {
      title: "Water Pipeline Leak & Stormwater Drain Complaint",
      detail:
        "continuous clean-water pipeline leakage / blocked stormwater drainage causing waterlogging and road base erosion",
      action:
        "deploy the Water Supply & Sewerage maintenance wing immediately to isolate the leak and clear the drain line",
    },
    streetlight: {
      title: "Non-Functional Streetlights & Dark Corridor Safety Report",
      detail:
        "non-functional streetlamps creating a dark, unsafe pedestrian and traffic corridor after dusk",
      action:
        "instruct the Electrical Wing line team to inspect the feeder pillar, replace faulty fixtures, and restore illumination",
    },
    garbage: {
      title: "Solid Waste Accumulation & Sanitation Escalation",
      detail:
        "uncollected solid waste accumulation and overflowing garbage dump creating an unhygienic public health nuisance",
      action:
        "dispatch the Solid Waste Management marshal and collection vehicle to clear the spot and sanitize the stretch",
    },
  };

  const spec = issueTextMap[kind];
  const subject = `${spec.title} — ${wardLine || address}`;
  const body = `${addressee}

I am writing as a resident to formally report ${spec.detail} at ${address}${
    wardLine ? ` (${wardLine})` : ""
  }.

Exact GPS Location: ${gpsLine}

Kindly ${spec.action}. Please acknowledge this complaint with a docket/reference number and an expected turnaround timeline for completion.

Sincerely,
Resident, ${wardLine || address}`;

  return { subject, body };
}

export function WardOfficialDirectoryWidget() {
  const { reports } = useCivicData();

  const [locationInput, setLocationInput] = useState(WARD_PRESETS[0].address);
  const [activeTarget, setActiveTarget] = useState<{
    address: string;
    lat: number;
    lng: number;
  }>({
    address: WARD_PRESETS[0].address,
    lat: WARD_PRESETS[0].lat,
    lng: WARD_PRESETS[0].lng,
  });

  const [wardInfo, setWardInfo] = useState<MunicipalityInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [templateKind, setTemplateKind] = useState<TemplateKind>("scraped");
  const [focusedOfficer, setFocusedOfficer] =
    useState<MunicipalityContact | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [copiedSocial, setCopiedSocial] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const fetchWardDirectory = useCallback(
    async (
      address: string,
      lat: number,
      lng: number,
      category = "Civic infrastructure"
    ) => {
      setLoading(true);
      setErrorMsg(null);
      setFocusedOfficer(null);
      try {
        const res = await fetch("/api/find-municipality", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat,
            lng,
            address,
            category,
            description: `Retrieve full ward councillor, local department engineers, and escalation email templates for ${address}.`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.error || "Could not look up ward officials for that location."
          );
        }
        const info = data as MunicipalityInfo;
        setWardInfo(info);
        setActiveTarget({ address, lat, lng });
        setTemplateKind("scraped");
      } catch (err: any) {
        setErrorMsg(
          err?.message ||
            "Ward directory lookup is temporarily unavailable. Please retry."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const statusRes = await fetch("/api/ai-status");
        const statusData = await statusRes.json().catch(() => ({}));
        if (!active) return;
        if (statusData.configured) {
          fetchWardDirectory(
            WARD_PRESETS[0].address,
            WARD_PRESETS[0].lat,
            WARD_PRESETS[0].lng
          );
        } else {
          setErrorMsg(
            "Configure your GEMINI_API_KEY in Settings > Secrets to look up ward councillors and municipal engineers."
          );
        }
      } catch {
        if (active) {
          fetchWardDirectory(
            WARD_PRESETS[0].address,
            WARD_PRESETS[0].lat,
            WARD_PRESETS[0].lng
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchWardDirectory]);

  const allOfficials = useMemo(() => {
    if (!wardInfo) return [];
    const reps = (wardInfo.electedRepresentatives || []).map((r) => ({
      ...r,
      roleTag: r.roleTag || ("councillor" as const),
      group: "elected" as const,
    }));
    const engineers = (wardInfo.contacts || []).map((c) => ({
      ...c,
      roleTag: c.roleTag || ("general" as const),
      group: "department" as const,
    }));
    return [...reps, ...engineers];
  }, [wardInfo]);

  const discoveredEmails = useMemo(() => {
    const map = new Map<string, string>();
    for (const off of allOfficials) {
      const em = (off.email || "").trim().toLowerCase();
      if (EMAIL_RE.test(em) && !map.has(em)) {
        map.set(em, off.name || off.designation || off.department);
      }
    }
    for (const em of wardInfo?.escalationEmails || []) {
      const clean = em.trim().toLowerCase();
      if (EMAIL_RE.test(clean) && !map.has(clean)) {
        map.set(clean, "Municipal Escalation Desk");
      }
    }
    return Array.from(map.entries()).map(([email, label]) => ({
      email,
      label,
    }));
  }, [allOfficials, wardInfo]);

  useEffect(() => {
    if (!wardInfo) return;
    const built = buildDirectTemplate(
      templateKind,
      wardInfo,
      activeTarget.address,
      activeTarget.lat,
      activeTarget.lng,
      focusedOfficer
    );
    setSubject(built.subject);
    setBody(built.body);

    if (focusedOfficer?.email && EMAIL_RE.test(focusedOfficer.email.trim())) {
      setSelectedEmails([focusedOfficer.email.trim().toLowerCase()]);
      return;
    }

    const opt = TEMPLATE_OPTIONS.find((t) => t.id === templateKind);
    if (opt?.roleTag) {
      const matched = allOfficials
        .filter(
          (o) =>
            o.roleTag === opt.roleTag ||
            o.roleTag === "councillor" ||
            o.roleTag === "commissioner"
        )
        .map((o) => (o.email || "").trim().toLowerCase())
        .filter((em) => EMAIL_RE.test(em));
      const unique = Array.from(new Set(matched));
      setSelectedEmails(
        unique.length > 0 ? unique : discoveredEmails.map((d) => d.email)
      );
    } else {
      setSelectedEmails(discoveredEmails.map((d) => d.email));
    }
  }, [
    wardInfo,
    templateKind,
    focusedOfficer,
    activeTarget,
    allOfficials,
    discoveredEmails,
  ]);

  const handleSearchWard = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = locationInput.trim();
    if (!query || loading) return;

    const matchedReport = reports.find((r) =>
      r.address.toLowerCase().includes(query.toLowerCase())
    );
    if (matchedReport) {
      await fetchWardDirectory(
        matchedReport.address,
        matchedReport.lat,
        matchedReport.lng,
        matchedReport.category
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    let nextLat = activeTarget.lat;
    let nextLng = activeTarget.lng;
    let resolvedAddress = query;

    try {
      const geoRes = await fetch(
        `/api/geocode?address=${encodeURIComponent(query)}`
      );
      if (geoRes.ok) {
        const geo = await geoRes.json().catch(() => ({}));
        if (typeof geo.lat === "number" && typeof geo.lng === "number") {
          nextLat = geo.lat;
          nextLng = geo.lng;
          if (geo.formattedAddress) {
            resolvedAddress = geo.formattedAddress;
          }
        }
      }
    } catch {
      // proceed with text query
    }

    await fetchWardDirectory(resolvedAddress, nextLat, nextLng);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let resolvedAddress = `${lat.toFixed(4)} N, ${lng.toFixed(4)} E`;
        try {
          const geoRes = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (geoRes.ok) {
            const geo = await geoRes.json().catch(() => ({}));
            if (geo.formattedAddress) {
              resolvedAddress = geo.formattedAddress;
            }
          }
        } catch {
          // fallback to coordinates
        }
        setLocationInput(resolvedAddress);
        setLocating(false);
        await fetchWardDirectory(resolvedAddress, lat, lng);
      },
      () => {
        setErrorMsg(
          "Location access was denied. Enter your ward, road, or neighborhood name instead."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 9000 }
    );
  };

  const filteredElected = useMemo(() => {
    const list = wardInfo?.electedRepresentatives || [];
    if (roleFilter === "all" || roleFilter === "councillor") return list;
    return [];
  }, [wardInfo, roleFilter]);

  const filteredEngineers = useMemo(() => {
    const list = wardInfo?.contacts || [];
    if (roleFilter === "all") return list;
    if (roleFilter === "councillor") return [];
    return list.filter((c) => c.roleTag === roleFilter);
  }, [wardInfo, roleFilter]);

  const toggleRecipient = (email: string) => {
    setSelectedEmails((prev) =>
      prev.includes(email) ? prev.filter((x) => x !== email) : [...prev, email]
    );
  };

  const handleDraftToOfficer = (officer: MunicipalityContact) => {
    setFocusedOfficer(officer);
    if (officer.roleTag === "roads") setTemplateKind("pothole");
    else if (officer.roleTag === "water") setTemplateKind("water_leak");
    else if (officer.roleTag === "electrical") setTemplateKind("streetlight");
    else if (officer.roleTag === "sanitation") setTemplateKind("garbage");
    else setTemplateKind("scraped");
  };

  const handleCopyEmail = (email: string) => {
    navigator.clipboard
      ?.writeText(email)
      .then(() => {
        setCopiedEmail(email);
        setTimeout(() => setCopiedEmail(null), 1800);
      })
      .catch(() => {});
  };

  const handleCopyTemplate = () => {
    const text = `To: ${selectedEmails.join(", ")}\nSubject: ${subject}\n\n${body}`;
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedTemplate(true);
        setTimeout(() => setCopiedTemplate(false), 2000);
      })
      .catch(() => {});
  };

  const handleCopySocial = () => {
    if (!wardInfo?.socialPostDraft) return;
    navigator.clipboard
      ?.writeText(wardInfo.socialPostDraft)
      .then(() => {
        setCopiedSocial(true);
        setTimeout(() => setCopiedSocial(false), 2000);
      })
      .catch(() => {});
  };

  const mailtoHref = useMemo(() => {
    const to = selectedEmails[0] || "";
    const cc = selectedEmails.slice(1).join(",");
    const params = new URLSearchParams();
    if (cc) params.set("cc", cc);
    if (subject) params.set("subject", subject);
    if (body) params.set("body", body);
    return `mailto:${encodeURIComponent(to)}?${params.toString()}`;
  }, [selectedEmails, subject, body]);

  const modalMunicipalityInfo = useMemo<MunicipalityInfo | null>(() => {
    if (!wardInfo) return null;
    return {
      ...wardInfo,
      escalationEmails: selectedEmails,
      emailTemplate: {
        subject,
        body,
      },
    };
  }, [wardInfo, selectedEmails, subject, body]);

  const portalUrl = safeHref(wardInfo?.municipality?.portalUrl);
  const grievanceUrl = safeHref(wardInfo?.ward?.grievancePortalUrl);
  const activeTemplateSpec =
    TEMPLATE_OPTIONS.find((t) => t.id === templateKind) || TEMPLATE_OPTIONS[0];
  const hasVerifiedSources = Boolean(wardInfo?.sources && wardInfo.sources.length > 0);

  return (
    <section
      id="ward-directory"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b-2 border-[var(--color-ink)]">
        <div className="space-y-2 max-w-2xl min-w-0">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-ink)] leading-tight">
            Ward official directory
          </h2>
          <p className="text-sm text-[var(--color-ink-2)]">
            Look up local councillors, municipal department engineers, and pre-addressed complaint email templates for any neighborhood.
          </p>
        </div>

        <form
          onSubmit={handleSearchWard}
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Ward, road, or locality..."
              aria-label="Search municipal ward or locality"
              className="wf-input pl-9 w-56 sm:w-64"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="wf-btn wf-btn-ink wf-btn-sm h-[42px]"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Look up ward
          </button>

          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating || loading}
            className="wf-btn wf-btn-sm h-[42px]"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            Use GPS
          </button>
        </form>
      </div>

      {/* Joined Ward Preset Cells */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap border-2 border-[var(--color-ink)]">
          {WARD_PRESETS.map((preset, idx) => {
            const isSelected = activeTarget.address === preset.address;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={loading}
                onClick={() => {
                  setLocationInput(preset.address);
                  fetchWardDirectory(preset.address, preset.lat, preset.lng);
                }}
                className={`px-3.5 py-2 text-xs font-medium transition-colors duration-100 cursor-pointer whitespace-nowrap shrink-0 ${
                  idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
                } ${
                  isSelected
                    ? "bg-[var(--color-ink)] text-[var(--color-paper)] font-extrabold"
                    : "bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[var(--color-muted)] tabular-nums">
          {activeTarget.lat.toFixed(4)} N, {activeTarget.lng.toFixed(4)} E
        </span>
      </div>

      {errorMsg && (
        <div className="mt-6 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--color-danger)]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() =>
              fetchWardDirectory(
                activeTarget.address,
                activeTarget.lat,
                activeTarget.lng
              )
            }
            className="wf-btn wf-btn-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !wardInfo && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 gallery-surface p-6 space-y-4 animate-pulse">
            <div className="h-5 w-64 bg-[var(--color-paper-2)]" />
            <div className="h-3 w-80 bg-[var(--color-paper-2)]" />
            <div className="space-y-4 pt-4 border-t border-[var(--color-rule)]">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="space-y-2 py-2">
                  <div className="h-3 w-40 bg-[var(--color-paper-2)]" />
                  <div className="h-4 w-56 bg-[var(--color-paper-2)]" />
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 gallery-surface p-6 space-y-4 animate-pulse">
            <div className="h-5 w-48 bg-[var(--color-paper-2)]" />
            <div className="h-10 w-full bg-[var(--color-paper-2)]" />
            <div className="h-44 w-full bg-[var(--color-paper-2)]" />
          </div>
        </div>
      )}

      {wardInfo && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Scraped Officials Roster */}
          <div className="lg:col-span-7 gallery-surface p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-[var(--color-ink)]">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 signage-plate flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg sm:text-xl font-extrabold text-[var(--color-ink)] leading-snug">
                    {wardInfo.municipality?.name || "Municipal Authority"}
                  </h3>
                  <p className="text-xs text-[var(--color-muted)]">
                    {[
                      wardInfo.ward?.wardNumber,
                      wardInfo.ward?.wardName,
                      wardInfo.ward?.zoneName,
                      wardInfo.ward?.constituency,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    {portalUrl && (
                      <a
                        href={portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-extrabold text-[var(--color-accent)] underline underline-offset-4"
                      >
                        Official portal
                      </a>
                    )}
                    {grievanceUrl && (
                      <a
                        href={grievanceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                      >
                        Grievance portal
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-xs font-extrabold text-[var(--color-ink)] tabular-nums shrink-0">
                {allOfficials.length} listed
              </div>
            </div>

            {!hasVerifiedSources && (
              <div className="p-3 border border-[var(--color-ink)] bg-[var(--color-paper-2)] text-xs text-[var(--color-ink-2)]">
                Live web search quota was reached for this lookup; verify individual email addresses and phone numbers against the official municipal portal before sending.
              </div>
            )}

            {/* Department Filter Bar */}
            <div
              role="tablist"
              aria-label="Filter ward officials by department"
              className="flex items-center overflow-x-auto border-2 border-[var(--color-ink)]"
            >
              {ROLE_FILTER_TABS.map((tab, idx) => {
                const active = roleFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRoleFilter(tab.id)}
                    className={`px-3 py-2 text-xs font-medium transition-colors duration-100 cursor-pointer whitespace-nowrap shrink-0 ${
                      idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
                    } ${
                      active
                        ? "bg-[var(--color-ink)] text-[var(--color-paper)] font-extrabold"
                        : "bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {filteredElected.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-[var(--color-ink)] pb-2 border-b-2 border-[var(--color-ink)]">
                  Ward councillors and elected representatives
                </h4>
                <div className="divide-y divide-[var(--color-rule)]">
                  {filteredElected.map((rep, idx) => (
                    <OfficerDirectoryRow
                      key={`rep-${idx}`}
                      officer={rep}
                      isFocused={focusedOfficer === rep}
                      copiedEmail={copiedEmail}
                      onCopyEmail={handleCopyEmail}
                      onDraft={handleDraftToOfficer}
                    />
                  ))}
                </div>
              </div>
            )}

            {filteredEngineers.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-[var(--color-ink)] pb-2 border-b-2 border-[var(--color-ink)]">
                  Local department engineers and nodal officers
                </h4>
                <div className="divide-y divide-[var(--color-rule)]">
                  {filteredEngineers.map((off, idx) => (
                    <OfficerDirectoryRow
                      key={`eng-${idx}`}
                      officer={off}
                      isFocused={focusedOfficer === off}
                      copiedEmail={copiedEmail}
                      onCopyEmail={handleCopyEmail}
                      onDraft={handleDraftToOfficer}
                    />
                  ))}
                </div>
              </div>
            )}

            {filteredElected.length === 0 && filteredEngineers.length === 0 && (
              <div className="py-8 text-center text-xs text-[var(--color-muted)]">
                No officials listed under this department filter. Switch to all officials to view the full ward roster.
              </div>
            )}

            {wardInfo.sources && wardInfo.sources.length > 0 && (
              <div className="pt-4 border-t border-[var(--color-rule)] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-muted)]">
                <span className="font-extrabold text-[var(--color-ink)]">
                  Verified sources:
                </span>
                {wardInfo.sources.map((src, i) => {
                  const safe = safeHref(src.uri);
                  if (!safe) return null;
                  return (
                    <a
                      key={i}
                      href={safe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4 hover:text-[var(--color-accent)] max-w-[200px] truncate"
                    >
                      {src.title}
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Direct Civic Email Templates */}
          <div className="lg:col-span-5 gallery-surface p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b-2 border-[var(--color-ink)]">
              <div className="space-y-1 min-w-0">
                <h3 className="text-lg font-extrabold text-[var(--color-ink)]">
                  Direct email template
                </h3>
                <p className="text-xs text-[var(--color-muted)]">
                  {focusedOfficer
                    ? `Addressed to ${
                        focusedOfficer.name || focusedOfficer.designation
                      }`
                    : "Pre-addressed to ward councillors and engineers"}
                </p>
              </div>
              {focusedOfficer && (
                <button
                  type="button"
                  onClick={() => setFocusedOfficer(null)}
                  className="text-xs font-extrabold text-[var(--color-accent)] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset to all
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ward-email-template-kind"
                className="block text-xs font-medium text-[var(--color-muted)]"
              >
                Issue template
              </label>
              <select
                id="ward-email-template-kind"
                value={templateKind}
                onChange={(e) => {
                  setFocusedOfficer(null);
                  setTemplateKind(e.target.value as TemplateKind);
                }}
                className="wf-input"
              >
                {TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {discoveredEmails.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
                  <span>Recipients ({selectedEmails.length} selected)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedEmails(
                        selectedEmails.length === discoveredEmails.length
                          ? []
                          : discoveredEmails.map((d) => d.email)
                      )
                    }
                    className="font-extrabold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)] cursor-pointer"
                  >
                    {selectedEmails.length === discoveredEmails.length
                      ? "Clear"
                      : "Select all"}
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)]">
                  {discoveredEmails.map((rec) => {
                    const checked = selectedEmails.includes(rec.email);
                    return (
                      <label
                        key={rec.email}
                        className="flex items-center gap-2.5 py-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRecipient(rec.email)}
                          className="accent-[var(--color-accent)] w-3.5 h-3.5 shrink-0"
                        />
                        <span className="text-[var(--color-ink)] truncate">
                          {rec.email}
                        </span>
                        <span className="text-[var(--color-muted)] truncate text-[11px] ml-auto">
                          {rec.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="ward-template-subject"
                className="block text-xs font-medium text-[var(--color-muted)]"
              >
                Subject
              </label>
              <input
                id="ward-template-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="wf-input text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ward-template-body"
                className="block text-xs font-medium text-[var(--color-muted)]"
              >
                Formal escalation letter
              </label>
              <textarea
                id="ward-template-body"
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="wf-input text-xs leading-relaxed"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEmailModalOpen(true)}
                className="wf-btn wf-btn-primary w-full"
              >
                <Send className="w-3.5 h-3.5" />
                Send via Gmail ({selectedEmails.length})
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <a href={mailtoHref} className="wf-btn wf-btn-sm w-full">
                  <Mail className="w-3.5 h-3.5" />
                  Mail app
                </a>

                <button
                  type="button"
                  onClick={handleCopyTemplate}
                  className="wf-btn wf-btn-sm w-full"
                >
                  {copiedTemplate ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy draft
                    </>
                  )}
                </button>
              </div>

              {wardInfo.socialPostDraft && (
                <button
                  type="button"
                  onClick={handleCopySocial}
                  className="w-full py-2 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-accent)] underline-offset-4 hover:underline inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedSocial ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Public post copied
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      Copy public post draft
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {modalMunicipalityInfo && (
        <ComplaintEmailModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          municipalityInfo={modalMunicipalityInfo}
          address={activeTarget.address}
          lat={activeTarget.lat}
          lng={activeTarget.lng}
          category={activeTemplateSpec.categoryLabel}
          severity={4}
          description={body}
        />
      )}
    </section>
  );
}

const OfficerDirectoryRow: React.FC<{
  officer: MunicipalityContact;
  isFocused: boolean;
  copiedEmail: string | null;
  onCopyEmail: (email: string) => void;
  onDraft: (officer: MunicipalityContact) => void;
}> = ({ officer, isFocused, copiedEmail, onCopyEmail, onDraft }) => {
  const roleLabel =
    (officer.roleTag && ROLE_LABELS[officer.roleTag]) || officer.department;
  const cleanEmail = (officer.email || "").trim();

  return (
    <div
      className={`py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors duration-100 ${
        isFocused ? "bg-[var(--color-paper-2)] -mx-3 px-3" : ""
      }`}
    >
      <div className="min-w-0 space-y-1">
        <div className="text-xs font-medium text-[var(--color-muted)]">
          {roleLabel}
          {officer.designation && officer.name ? `, ${officer.designation}` : ""}
        </div>

        <div className="text-sm font-extrabold text-[var(--color-ink)]">
          {officer.name || officer.designation}
        </div>

        {officer.office && (
          <p className="text-xs text-[var(--color-muted)]">{officer.office}</p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
          {officer.phone && (
            <a
              href={`tel:${officer.phone.replace(/[^0-9+]/g, "")}`}
              className="inline-flex items-center gap-1 text-[var(--color-ink)] hover:text-[var(--color-accent)] tabular-nums"
            >
              <Phone className="w-3 h-3 text-[var(--color-muted)]" />
              {officer.phone}
            </a>
          )}
          {cleanEmail && (
            <button
              type="button"
              onClick={() => onCopyEmail(cleanEmail)}
              title="Copy official email"
              className="inline-flex items-center gap-1 text-[var(--color-accent)] hover:underline break-all cursor-pointer text-left"
            >
              {copiedEmail === cleanEmail ? (
                <Check className="w-3 h-3 shrink-0" />
              ) : (
                <Mail className="w-3 h-3 shrink-0" />
              )}
              {cleanEmail}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:pt-1">
        <button
          type="button"
          onClick={() => onDraft(officer)}
          className={`wf-btn wf-btn-sm ${isFocused ? "wf-btn-primary" : ""}`}
        >
          <Mail className="w-3 h-3" />
          {isFocused ? "Drafting" : "Draft email"}
        </button>
      </div>
    </div>
  );
};
