import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-google-maps";
import { GoogleMapsOverlay } from "@deck.gl/google-maps";
import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import { CivicReport } from "../types/civic";

interface HeatmapOverlayProps {
  reports: CivicReport[];
  visible: boolean;
}

export function HeatmapOverlay({ reports, visible }: HeatmapOverlayProps) {
  const map = useMap();
  const overlayRef = useRef<GoogleMapsOverlay | null>(null);

  useEffect(() => {
    if (!map || !visible) {
      if (overlayRef.current) {
        try {
          overlayRef.current.setMap(null);
        } catch {
          // ignore WebGL cleanup warning
        }
        overlayRef.current = null;
      }
      return;
    }

    try {
      const layer = new HeatmapLayer<CivicReport>({
        id: "civic-density-heatmap",
        data: reports.filter(
          (r) => typeof r.lat === "number" && typeof r.lng === "number"
        ),
        getPosition: (d) => [d.lng, d.lat],
        getWeight: (d) => (d.severity || 1) * 2 + (d.corroborationCount || 0),
        radiusPixels: 48,
        intensity: 1.4,
        threshold: 0.08,
      });

      if (!overlayRef.current) {
        overlayRef.current = new GoogleMapsOverlay({ layers: [layer] });
        overlayRef.current.setMap(map);
      } else {
        overlayRef.current.setProps({ layers: [layer] });
      }
    } catch (err) {
      console.warn("[HeatmapOverlay] WebGL overlay unavailable:", err);
    }

    return () => {
      if (overlayRef.current) {
        try {
          overlayRef.current.setMap(null);
        } catch {
          // ignore cleanup
        }
        overlayRef.current = null;
      }
    };
  }, [map, reports, visible]);

  return null;
}
