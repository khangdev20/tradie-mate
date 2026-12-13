"use client";

// Customer live tracking (ADR-0055). Public, no account: the link token is the only key.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import mapboxgl from "mapbox-gl";
import { StatusBadge, MapPanel, AppButton, EmptyState } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { ApiError, apiGet } from "@/lib/api";
import { decodePolyline } from "@/lib/polyline";
import "mapbox-gl/dist/mapbox-gl.css";

type LatLng = { latitude: number; longitude: number };

type TrackData = {
  tradieName: string;
  tradieFirstName: string;
  plateDisplay: string;
  status: string;
  jobTitle: string;
  isActive: boolean;
  isStale: boolean;
  latitude: number | null;
  longitude: number | null;
  etaSeconds: number | null;
  distanceRemainingMeters: number | null;
  routePolyline: string | null;
  updatedAt: string | null;
  arrivedAt: string | null;
  destination: LatLng | null;
};

type Phase = "on_the_way" | "arrived" | "working" | "done" | "cancelled" | "not_started";

const TRADIE_COLOR = "#2E6B45"; // tokens.cta
const HOME_COLOR = "#1A1A1A"; // tokens.textPrimary

function phaseOf(status: string): Phase {
  switch (status) {
    case "COMMUTING":
      return "on_the_way";
    case "ARRIVED":
      return "arrived";
    case "IN_PROGRESS":
      return "working";
    case "COMPLETED":
    case "INVOICED":
      return "done";
    case "CANCELLED":
      return "cancelled";
    default:
      return "not_started";
  }
}

/** Poll fast while the tradie is driving, slower once they are there, never after. */
function pollInterval(data: TrackData | undefined): number | false {
  if (!data) return 10_000;
  const phase = phaseOf(data.status);
  if (phase === "on_the_way") return 10_000;
  if (phase === "arrived" || phase === "working" || phase === "not_started") return 30_000;
  return false;
}

function headline(phase: Phase, name: string): string {
  switch (phase) {
    case "on_the_way":
      return `${name} is on the way`;
    case "arrived":
      return `${name} has arrived`;
    case "working":
      return `${name} is working on your job`;
    case "done":
      return "Your job is complete";
    case "cancelled":
      return "This visit was cancelled";
    default:
      return `${name} isn't on the way yet`;
  }
}

function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.max(50, Math.round(meters / 50) * 50)} m` : `${(meters / 1000).toFixed(1)} km`;
}

function formatClock(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/** Seconds since `iso`, re-rendered every 5 s so "updated 20 s ago" stays honest. */
function useSecondsSince(iso: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, [iso]);
  if (!iso) return null;
  return Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
}

function TrackMap({
  tradie,
  destination,
  polyline,
  tradieName,
  reducedMotion,
}: {
  tradie: LatLng | null;
  destination: LatLng | null;
  polyline: string | null;
  tradieName: string;
  reducedMotion: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const tradieMarker = useRef<mapboxgl.Marker | null>(null);
  const homeMarker = useRef<mapboxgl.Marker | null>(null);
  const framed = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const start = tradie ?? destination;

  // Create the map once and keep it for the life of the page.
  useEffect(() => {
    const accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!containerRef.current || mapRef.current || !accessToken || !start) return;
    mapboxgl.accessToken = accessToken;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [start.longitude, start.latitude],
      zoom: 13,
    });
    map.getCanvas().setAttribute("aria-label", `Map showing ${tradieName}'s location and your address`);
    map.on("load", () => setLoaded(true));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      tradieMarker.current = null;
      homeMarker.current = null;
      framed.current = false;
      setLoaded(false);
    };
    // `start` only matters for the first render with a position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start === null, tradieName]);

  // Destination marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!destination) {
      homeMarker.current?.remove();
      homeMarker.current = null;
      return;
    }
    if (!homeMarker.current) {
      homeMarker.current = new mapboxgl.Marker({ color: HOME_COLOR }).setLngLat([destination.longitude, destination.latitude]).addTo(map);
      homeMarker.current.getElement().setAttribute("aria-label", "Your address");
    } else {
      homeMarker.current.setLngLat([destination.longitude, destination.latitude]);
    }
  }, [destination?.latitude, destination?.longitude, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tradie marker + camera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!tradie) {
      tradieMarker.current?.remove();
      tradieMarker.current = null;
      return;
    }
    const lngLat: [number, number] = [tradie.longitude, tradie.latitude];
    if (!tradieMarker.current) {
      tradieMarker.current = new mapboxgl.Marker({ color: TRADIE_COLOR }).setLngLat(lngLat).addTo(map);
      tradieMarker.current.getElement().setAttribute("aria-label", `${tradieName}'s location`);
    } else {
      tradieMarker.current.setLngLat(lngLat);
    }

    const duration = reducedMotion ? 0 : 800;
    if (!framed.current && destination) {
      const bounds = new mapboxgl.LngLatBounds(lngLat, lngLat).extend([destination.longitude, destination.latitude]);
      map.fitBounds(bounds, { padding: 56, maxZoom: 15, duration });
      framed.current = true;
    } else if (!map.getBounds()?.contains(lngLat)) {
      map.easeTo({ center: lngLat, duration });
    }
  }, [tradie?.latitude, tradie?.longitude, destination?.latitude, destination?.longitude, reducedMotion, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Route line.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const coordinates = polyline ? decodePolyline(polyline) : [];
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates },
    };
    const source = map.getSource("route") as mapboxgl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource("route", { type: "geojson", data });
    map.addLayer({
      id: "route",
      type: "line",
      source: "route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": TRADIE_COLOR, "line-width": 5, "line-opacity": 0.75 },
    });
  }, [polyline, loaded]);

  return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
}

export function TrackPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const reducedMotion = usePrefersReducedMotion();

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["track", token],
    queryFn: () => apiGet<TrackData>(`/public/track/${encodeURIComponent(token ?? "")}`),
    enabled: !!token,
    refetchInterval: (query) => pollInterval(query.state.data),
    retry: (failureCount, err) => !(err instanceof ApiError && err.status < 500) && failureCount < 2,
  });

  const secondsSince = useSecondsSince(data?.isActive ? data.updatedAt : null);
  const hasMapToken = Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  if (isLoading) {
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto" role="status" aria-label="Loading tracking">
        <div className="tm-skeleton h-36 w-full" />
        <div className="tm-skeleton h-80 w-full mt-6" />
      </div>
    );
  }

  if (error || !data) {
    const gone = error instanceof ApiError && (error.status === 404 || error.status === 410);
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto">
        <h1 className="sr-only">Live job tracking</h1>
        <EmptyState
          title={gone ? "Tracking link expired or invalid" : "Tracking is unavailable right now"}
          description={gone ? "Ask your tradie to share a fresh tracking link." : "Check your connection and try again in a moment."}
          action={gone ? undefined : (
            <AppButton variant="secondary" size="sm" onClick={() => refetch()}>
              <Icon name="sync" size={14} />
              Try again
            </AppButton>
          )}
        />
      </div>
    );
  }

  const name = data.tradieFirstName || data.tradieName || "Your tradie";
  const phase = phaseOf(data.status);
  const tradie = data.latitude !== null && data.longitude !== null ? { latitude: data.latitude, longitude: data.longitude } : null;
  const onTheWay = phase === "on_the_way";
  const etaMin = onTheWay && data.etaSeconds !== null ? Math.max(1, Math.ceil(data.etaSeconds / 60)) : null;
  const showMap = hasMapToken && onTheWay && (tradie !== null || data.destination !== null);

  const badge = (() => {
    if (onTheWay && !tradie) return { variant: "neutral" as const, label: "Waiting for location" };
    if (onTheWay && data.isStale) return { variant: "warning" as const, label: "Signal lost" };
    if (onTheWay) return { variant: "success" as const, label: "Live" };
    if (phase === "arrived" || phase === "working") return { variant: "success" as const, label: phase === "arrived" ? "Arrived" : "Working" };
    if (phase === "done") return { variant: "info" as const, label: "Complete" };
    if (phase === "cancelled") return { variant: "danger" as const, label: "Cancelled" };
    return { variant: "neutral" as const, label: "Not started" };
  })();

  // Announced politely; only changes with the phase or the rounded ETA minute.
  const summary = onTheWay
    ? tradie
      ? etaMin !== null
        ? `${name} is about ${etaMin} minute${etaMin === 1 ? "" : "s"} away.`
        : `${name} is on the way.`
      : `Waiting for ${name}'s location.`
    : headline(phase, name) + ".";

  return (
    <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto">
      <section className="card p-8" aria-labelledby="track-heading">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 id="track-heading" className="text-title text-ink">{headline(phase, name)}</h1>
            <p className="text-caption text-stone mt-1">{data.jobTitle}</p>
          </div>
          <StatusBadge
            variant={badge.variant}
            icon={onTheWay && tradie && !data.isStale ? <Icon name="navigate" size={12} /> : undefined}
            label={badge.label}
          />
        </div>

        <p role="status" aria-live="polite" className="sr-only">{summary}</p>

        <dl className="flex flex-wrap items-start gap-x-8 gap-y-3 mt-6 border-t border-line pt-5">
          <div>
            <dt className="sl block">Vehicle</dt>
            <dd className="text-item text-ink flex items-center gap-2 mt-1">
              <Icon name="truck" size={16} />
              {data.plateDisplay}
            </dd>
          </div>
          {etaMin !== null && (
            <div>
              <dt className="sl block">Estimated arrival</dt>
              <dd className="sv text-cta mt-1">About {etaMin} min</dd>
            </div>
          )}
          {onTheWay && data.distanceRemainingMeters !== null && (
            <div>
              <dt className="sl block">Distance</dt>
              <dd className="text-item text-ink mt-1">{formatDistance(data.distanceRemainingMeters)}</dd>
            </div>
          )}
          {phase === "arrived" && data.arrivedAt && (
            <div>
              <dt className="sl block">Arrived</dt>
              <dd className="text-item text-ink mt-1">{formatClock(data.arrivedAt)}</dd>
            </div>
          )}
        </dl>

        {onTheWay && !tradie && (
          <p className="text-caption text-stone mt-4">
            {name} has started the trip. Their location will show here in a moment.
          </p>
        )}
        {onTheWay && tradie && data.isStale && (
          <p className="text-caption text-stone mt-4 flex items-start gap-2">
            <Icon name="wifi-off" size={16} />
            <span>Location hasn&apos;t updated for a minute. {name} may be in a low-signal area.</span>
          </p>
        )}
        {phase === "not_started" && (
          <p className="text-caption text-stone mt-4">This page will update when {name} starts driving to you.</p>
        )}

        {phase !== "done" && phase !== "cancelled" && (
          <AppButton variant="secondary" size="sm" onClick={() => refetch()} className="mt-6" disabled={isFetching}>
            <Icon name="sync" size={14} />
            {isFetching ? "Refreshing…" : "Refresh"}
          </AppButton>
        )}
      </section>

      {showMap && (
        <figure className="mt-6">
          <MapPanel height={320}>
            <TrackMap
              tradie={tradie}
              destination={data.destination}
              polyline={data.routePolyline}
              tradieName={name}
              reducedMotion={reducedMotion}
            />
          </MapPanel>
          <figcaption className="text-caption text-stone mt-3">
            {tradie ? `Green pin: ${name}. Dark pin: your address.` : "Dark pin: your address."}{" "}
            {secondsSince !== null
              ? `Updated ${secondsSince < 10 ? "just now" : `${secondsSince} s ago`}. Refreshes every 10 seconds.`
              : "Refreshes every 10 seconds."}
          </figcaption>
        </figure>
      )}
    </div>
  );
}
