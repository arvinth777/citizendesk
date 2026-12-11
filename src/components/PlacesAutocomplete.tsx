import React, { useState, useEffect, useRef } from "react";
import { useMapsLibrary } from "@vis.gl/react-google-maps";
import { Search, MapPin, Loader2, X } from "lucide-react";

export interface SelectedPlace {
  address: string;
  lat: number;
  lng: number;
  name?: string;
}

interface PlacesAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  onPlaceSelect: (place: SelectedPlace) => void;
  placeholder?: string;
  className?: string;
}

function checkQuotaError(err: unknown) {
  const msg = String(err ?? "");
  if (
    msg.includes("OVER_QUERY_LIMIT") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("QuotaExceeded") ||
    msg.includes("429")
  ) {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
  }
}

export function PlacesAutocomplete({
  value,
  onChange,
  onPlaceSelect,
  placeholder = "Search street, junction, or neighborhood...",
  className = "",
}: PlacesAutocompleteProps) {
  const placesLib = useMapsLibrary("places");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const sessionTokenRef = useRef<any>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (!placesLib || !value || value.trim().length < 3 || !open) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setLoading(true);
        const PlacesAny = placesLib as any;
        if (!sessionTokenRef.current && PlacesAny.AutocompleteSessionToken) {
          sessionTokenRef.current = new PlacesAny.AutocompleteSessionToken();
        }
        if (PlacesAny.AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
          const { suggestions: fetched } =
            await PlacesAny.AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: value.trim(),
              sessionToken: sessionTokenRef.current,
            });
          setSuggestions(fetched || []);
        }
      } catch (err) {
        checkQuotaError(err);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [value, placesLib, open]);

  const handleSelect = async (suggestion: any) => {
    const prediction = suggestion?.placePrediction;
    if (!prediction) return;

    const fallbackText =
      prediction.text?.text || prediction.mainText?.text || value;

    setOpen(false);
    setSuggestions([]);
    onChange(fallbackText);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ["displayName", "formattedAddress", "location"],
      });
      sessionTokenRef.current = null;

      if (place.location) {
        const lat =
          typeof place.location.lat === "function"
            ? place.location.lat()
            : place.location.lat;
        const lng =
          typeof place.location.lng === "function"
            ? place.location.lng()
            : place.location.lng;
        const addr = place.formattedAddress || place.displayName || fallbackText;
        onChange(addr);
        onPlaceSelect({
          address: addr,
          lat,
          lng,
          name: place.displayName,
        });
      }
    } catch (err) {
      checkQuotaError(err);
    }
  };

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (open && suggestions.length > 0) {
                handleSelect(suggestions[0]);
              } else {
                setOpen(false);
              }
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-sm text-[#111315] dark:text-[#f4f2ec] placeholder:text-stone-400 focus:outline-none focus:border-[#d94126] transition-colors"
        />
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#d94126] absolute right-3" />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setSuggestions([]);
            }}
            aria-label="Clear search"
            className="p-1 text-stone-400 hover:text-[#111315] dark:hover:text-white absolute right-2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1.5 w-full rounded-xl bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 shadow-xl overflow-hidden divide-y divide-stone-900/8 dark:divide-white/8"
        >
          {suggestions.map((item, idx) => {
            const pred = item.placePrediction;
            const main = pred?.mainText?.text || pred?.text?.text || "Location";
            const secondary = pred?.secondaryText?.text || "";
            return (
              <li key={pred?.placeId || idx}>
                <button
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-stone-900/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#d94126] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111315] dark:text-[#f4f2ec] truncate">
                      {main}
                    </div>
                    {secondary && (
                      <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                        {secondary}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
