"use client";

import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import mapboxgl from "mapbox-gl";
import { StatusBadge, MapPanel, AppButton, EmptyState } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { apiGet } from "@/lib/api";
import "mapbox-gl/dist/mapbox-gl.css";

type TrackData = {
  tradieName: string;
  plateDisplay: string;
  status: string;
  etaSeconds: number | null;
  latitude: number;
  longitude: number;
  routePolyline: string | null;
  jobTitle: string;
  isActive: boolean;
};

export function TrackPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<mapboxgl.Map | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["track", token],
    queryFn: () => apiGet<TrackData>(`/public/track/${token}`),
    enabled: !!token,
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (!mapRef.current || !data?.latitude) return;
    const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!mapboxToken) return;

    mapboxgl.accessToken = mapboxToken;
    if (!mapInstance.current) {
      mapInstance.current = new mapboxgl.Map({
        container: mapRef.current,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [data.longitude, data.latitude],
        zoom: 13,
      });
    } else {
      mapInstance.current.setCenter([data.longitude, data.latitude]);
    }

    new mapboxgl.Marker({ color: "#2E6B45" })
      .setLngLat([data.longitude, data.latitude])
      .addTo(mapInstance.current);

    return () => {
      mapInstance.current?.remove();
      mapInstance.current = null;
    };
  }, [data?.latitude, data?.longitude]);

  if (isLoading) {
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto">
        <div className="tm-skeleton h-36 w-full" />
        <div className="tm-skeleton h-80 w-full mt-6" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto">
        <EmptyState
          title="Tracking link expired or invalid"
          description="Ask your tradie to share a fresh tracking link."
        />
      </div>
    );
  }

  const etaMin = data.etaSeconds ? Math.ceil(data.etaSeconds / 60) : null;

  return (
    <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-2xl mx-auto">
      <section className="card p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-title text-ink">{data.tradieName} is on the way</h1>
            <p className="text-caption text-stone mt-1">{data.jobTitle}</p>
          </div>
          <StatusBadge
            variant={data.isActive ? "success" : "neutral"}
            icon={data.isActive ? <Icon name="navigate" size={12} /> : undefined}
            label={data.isActive ? "Live" : "Offline"}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 mt-6 border-t border-line pt-5">
          <div>
            <span className="sl block">Vehicle</span>
            <span className="text-item text-ink flex items-center gap-2 mt-1">
              <Icon name="truck" size={16} />
              {data.plateDisplay}
            </span>
          </div>
          {etaMin && (
            <div>
              <span className="sl block">Estimated arrival</span>
              <span className="sv text-cta mt-1">~{etaMin} min</span>
            </div>
          )}
        </div>

        <AppButton
          variant="secondary"
          size="sm"
          onClick={() => refetch()}
          className="mt-6"
        >
          <Icon name="sync" size={14} />
          Refresh
        </AppButton>
      </section>

      <MapPanel height={320} className="mt-6">
        <div ref={mapRef} style={{ width: "100%", height: "100%" }} />
      </MapPanel>

      <p className="text-caption text-stone mt-3">
        Updates automatically every 10 seconds while your tradie is on the move.
      </p>
    </div>
  );
}
