import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Crosshair,
  RefreshCw,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
} from "lucide-react";
import { useMapsLibrary } from "@vis.gl/react-google-maps";
import { CivicPulseResponse } from "../types/civic";
import { CATEGORY_LABELS } from "../data/showcaseData";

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

export function LocalCivicPulse() {
  const geocodingLib = useMapsLibrary("geocoding");
  const [locationInput, setLocationInput] = useState("Bengaluru");
  const [activeLocation, setActiveLocation] = useState("Bengaluru");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [pulse, setPulse] = useState<CivicPulseResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "complaint" | "fix" | "advisory">(
    "all"
  );

  const fetchPulse = useCallback(
    async (locName: string, latLng?: { lat: number; lng: number } | null) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/local-civic-pulse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationName: locName,
            lat: latLng?.lat ?? null,
            lng: latLng?.lng ?? null,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(
            errData.error || "Could not load live local civic feed."
          );
        }
        const data: CivicPulseResponse = await res.json();
        setPulse(data);
        setActiveLocation(locName);
      } catch (err: any) {
        setErrorMsg(
          err?.message || "Live local civic feed is temporarily unavailable."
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
          fetchPulse("Bengaluru", { lat: 12.9716, lng: 77.5946 });
        } else {
          setErrorMsg(
            "Add your GEMINI_API_KEY in Settings > Secrets to load the live local civic news feed."
          );
        }
      } catch {
        if (active) {
          fetchPulse("Bengaluru", { lat: 12.9716, lng: 77.5946 });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchPulse]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setCoords(nextCoords);
        let resolvedLabel = `${nextCoords.lat.toFixed(3)} N, ${nextCoords.lng.toFixed(3)} E`;

        if (geocodingLib) {
          try {
            const geocoder = new geocodingLib.Geocoder();
            const res = await geocoder.geocode({ location: nextCoords });
            const comps = res.results?.[0]?.address_components || [];
            const sublocality = comps.find((c) =>
              c.types.includes("sublocality_level_1")
            )?.long_name;
            const city = comps.find((c) =>
              c.types.includes("locality")
            )?.long_name;
            const state = comps.find((c) =>
              c.types.includes("administrative_area_level_1")
            )?.long_name;
            const parts = [sublocality, city, state].filter(Boolean);
            if (parts.length > 0) {
              resolvedLabel = parts.slice(0, 2).join(", ");
            }
          } catch {
            // fallback to coordinates
          }
        }

        setLocationInput(resolvedLabel);
        setLocating(false);
        await fetchPulse(resolvedLabel, nextCoords);
      },
      () => {
        setErrorMsg(
          "Location access was denied. Type your city or ward name to load local news."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 9000 }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = locationInput.trim();
    if (!trimmed) return;
    setCoords(null);
    fetchPulse(trimmed, null);
  };

  const visibleItems = (pulse?.items || []).filter(
    (item) => filter === "all" || item.kind === filter
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b-2 border-[var(--color-ink)]">
        <div className="space-y-2 max-w-2xl min-w-0">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-ink)] leading-tight">
            Local civic feed: {pulse?.locationSummary || activeLocation}
          </h2>
          <p className="text-sm text-[var(--color-ink-2)]">
            Recent road complaints, municipal repair drives, and street advisories pulled from local reports.
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="City, ward, or area..."
              aria-label="Search city or neighborhood for live civic news"
              className="wf-input pl-9 w-52 sm:w-60"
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
            Scan area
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

      {/* Joined Square Filter Cells */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap border-2 border-[var(--color-ink)]">
          {[
            { id: "all" as const, label: "All signals" },
            { id: "complaint" as const, label: "Complaints" },
            { id: "fix" as const, label: "Verified fixes" },
            { id: "advisory" as const, label: "Advisories" },
          ].map((tab, idx) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium transition-colors duration-100 cursor-pointer whitespace-nowrap shrink-0 ${
                idx > 0 ? "border-l-2 border-[var(--color-ink)]" : ""
              } ${
                filter === tab.id
                  ? "bg-[var(--color-ink)] text-[var(--color-paper)] font-extrabold"
                  : "bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {pulse?.fetchedAt && (
          <span className="text-xs text-[var(--color-muted)] tabular-nums">
            Updated{" "}
            {new Date(pulse.fetchedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="mt-6 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--color-danger)]">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() =>
              fetchPulse(locationInput.trim() || activeLocation, coords)
            }
            disabled={loading}
            className="wf-btn wf-btn-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !pulse && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="gallery-surface p-5 space-y-3 animate-pulse"
            >
              <div className="h-3 w-32 bg-[var(--color-paper-2)]" />
              <div className="h-5 w-5/6 bg-[var(--color-paper-2)]" />
              <div className="h-3 w-full bg-[var(--color-paper-2)]" />
              <div className="h-3 w-4/5 bg-[var(--color-paper-2)]" />
            </div>
          ))}
        </div>
      )}

      {visibleItems.length > 0 && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleItems.map((item) => {
            const validSourceUrl = safeHref(item.sourceUrl);
            const prefillQuery = new URLSearchParams({
              category: item.category,
              address: item.neighborhood,
              desc: `${item.title}. ${item.summary}`,
            }).toString();

            const kindTone =
              item.kind === "fix"
                ? "text-[var(--color-status-resolved)]"
                : item.kind === "advisory"
                ? "text-[var(--color-status-verified)]"
                : "text-[var(--color-status-open)]";

            const KindIcon =
              item.kind === "fix"
                ? CheckCircle2
                : item.kind === "advisory"
                ? Info
                : AlertTriangle;

            return (
              <article
                key={item.id}
                className="gallery-surface p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[var(--color-rule)]">
                    <span
                      className={`inline-flex items-center gap-1.5 font-extrabold ${kindTone}`}
                    >
                      <KindIcon className="w-3.5 h-3.5" />
                      {item.kind === "fix"
                        ? "Fix update"
                        : item.kind === "advisory"
                        ? "Advisory"
                        : "Complaint"}
                    </span>
                    <span className="text-[var(--color-muted)] truncate">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                  </div>

                  <h3 className="text-base font-extrabold text-[var(--color-ink)] leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-[var(--color-ink-2)] leading-relaxed">
                    {item.summary}
                  </p>

                  <div className="text-xs text-[var(--color-muted)] space-y-0.5">
                    <div>{item.neighborhood}</div>
                    <div>{item.sourceName}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--color-rule)] flex items-center justify-between gap-3 text-xs">
                  {validSourceUrl ? (
                    <a
                      href={validSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
                    >
                      Source article
                    </a>
                  ) : (
                    <span className="text-[var(--color-muted)]">Local report</span>
                  )}

                  <Link
                    to={`/report?${prefillQuery}`}
                    className="font-extrabold text-[var(--color-accent)] underline underline-offset-4 hover:text-[var(--color-ink)]"
                  >
                    Pin and escalate
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && pulse && visibleItems.length === 0 && (
        <div className="mt-6 signage-well p-6 text-center text-sm text-[var(--color-ink-2)]">
          No items matched this filter for {activeLocation}. Switch to all signals or scan another ward.
        </div>
      )}

      {pulse?.sources && pulse.sources.length > 0 && (
        <div className="mt-6 pt-4 border-t border-[var(--color-rule)] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--color-muted)]">
          <span className="font-extrabold text-[var(--color-ink)]">Sources:</span>
          {pulse.sources.map((src, i) => {
            const safe = safeHref(src.uri);
            if (!safe) return null;
            return (
              <a
                key={i}
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-[var(--color-accent)] max-w-[220px] truncate"
              >
                {src.title}
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
