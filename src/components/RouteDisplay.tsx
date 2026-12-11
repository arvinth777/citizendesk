import { useEffect, useRef } from "react";
import { useMap, useMapsLibrary } from "@vis.gl/react-google-maps";

export interface RouteStop {
  lat: number;
  lng: number;
  label?: string;
}

export interface RouteMetrics {
  distanceKm: string;
  durationMin: number;
  stopCount: number;
}

interface RouteDisplayProps {
  stops: RouteStop[];
  strokeColor?: string;
  onRouteCalculated?: (metrics: RouteMetrics | null) => void;
}

export function RouteDisplay({
  stops,
  strokeColor = "#163024",
  onRouteCalculated,
}: RouteDisplayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const stopsRef = useRef<RouteStop[]>(stops);
  const onCalcRef = useRef(onRouteCalculated);
  stopsRef.current = stops;
  onCalcRef.current = onRouteCalculated;

  const stopsKey = stops
    .map((s) => `${s.lat.toFixed(6)},${s.lng.toFixed(6)}`)
    .join("|");

  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    const currentStops = stopsRef.current;

    if (!map || !routesLib || currentStops.length < 2) {
      clearPolylines();
      onCalcRef.current?.(null);
      return;
    }

    let cancelled = false;

    const compute = async () => {
      clearPolylines();
      const origin = { lat: currentStops[0].lat, lng: currentStops[0].lng };
      const destination = {
        lat: currentStops[currentStops.length - 1].lat,
        lng: currentStops[currentStops.length - 1].lng,
      };
      const intermediates = currentStops.slice(1, -1).map((s) => ({
        location: { lat: s.lat, lng: s.lng },
      }));

      try {
        const RoutesAny = routesLib as any;
        if (RoutesAny?.Route?.computeRoutes) {
          const request: any = {
            origin,
            destination,
            travelMode: "DRIVING",
            fields: ["path", "distanceMeters", "durationMillis"],
          };
          if (intermediates.length > 0) {
            request.intermediates = intermediates;
          }

          const { routes } = await RoutesAny.Route.computeRoutes(request);
          if (cancelled || !routes || routes.length === 0) return;

          const primaryRoute = routes[0];
          let created: google.maps.Polyline[] = [];

          if (typeof primaryRoute.createPolylines === "function") {
            created = primaryRoute.createPolylines({
              polylineOptions: {
                strokeColor,
                strokeOpacity: 0.9,
                strokeWeight: 5,
              },
            });
            created.forEach((p) => p.setMap(map));
          } else if (primaryRoute.path) {
            const poly = new google.maps.Polyline({
              path: primaryRoute.path,
              strokeColor,
              strokeOpacity: 0.9,
              strokeWeight: 5,
              map,
            });
            created = [poly];
          }

          polylinesRef.current = created;

          // Fit bounds around all route stops
          const bounds = new google.maps.LatLngBounds();
          currentStops.forEach((s) =>
            bounds.extend({ lat: s.lat, lng: s.lng })
          );
          map.fitBounds(bounds, 64);

          const distKm = primaryRoute.distanceMeters
            ? (primaryRoute.distanceMeters / 1000).toFixed(1)
            : "—";
          const durMin = primaryRoute.durationMillis
            ? Math.max(1, Math.round(primaryRoute.durationMillis / 60000))
            : 0;

          onCalcRef.current?.({
            distanceKm: distKm,
            durationMin: durMin,
            stopCount: currentStops.length,
          });
        }
      } catch (err) {
        const msg = String(err ?? "");
        if (
          msg.includes("OVER_QUERY_LIMIT") ||
          msg.includes("RESOURCE_EXHAUSTED") ||
          msg.includes("429")
        ) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        }
        // Fallback straight-segment guide line so crew order stays visible
        if (!cancelled) {
          const fallbackPoly = new google.maps.Polyline({
            path: currentStops.map((s) => ({ lat: s.lat, lng: s.lng })),
            strokeColor,
            strokeOpacity: 0.7,
            strokeWeight: 3,
            geodesic: true,
            map,
          });
          polylinesRef.current = [fallbackPoly];
          onCalcRef.current?.(null);
        }
      }
    };

    compute();

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [map, routesLib, stopsKey, strokeColor]);

  return null;
}
