"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";

interface MapPoint {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  detail?: string;
}

interface MapsConfig {
  configured: boolean;
  browserKey: string | null;
  note: string;
}

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (element: HTMLElement, options: Record<string, unknown>) => unknown;
        Marker: new (options: Record<string, unknown>) => {
          addListener: (event: string, handler: () => void) => void;
        };
        InfoWindow: new (options: { content: string }) => { open: (options: { map: unknown; anchor: unknown }) => void };
      };
    };
  }
}

export function MapsPanel({ points, emptyLabel = "No registered locations" }: { points: MapPoint[]; emptyLabel?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState<MapsConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiFetch<MapsConfig>("/v1/maps/config")
      .then((response) => { if (!cancelled) setConfig(response.data); })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Maps configuration could not be loaded."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!config?.configured || !config.browserKey || !container.current) return;
    const key = encodeURIComponent(config.browserKey);
    const scriptId = "agri360-google-maps";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${key}`;
      script.async = true;
      document.head.appendChild(script);
    }

    const render = () => {
      if (!window.google?.maps || !container.current) return;
      const valid = points.filter((point) => point.latitude !== null && point.longitude !== null);
      if (!valid.length) return;
      const first = valid[0];
      const map = new window.google.maps.Map(container.current, {
        center: { lat: first.latitude, lng: first.longitude },
        zoom: 9,
      });
      for (const point of valid) {
        const marker = new window.google.maps.Marker({
          map,
          position: { lat: point.latitude, lng: point.longitude },
          title: point.name,
        });
        const info = new window.google.maps.InfoWindow({
          content: `<strong>${point.name}</strong>${point.detail ? `<br/>${point.detail}` : ""}`,
        });
        marker.addListener("click", () => info.open({ map, anchor: marker }));
      }
    };
    script.addEventListener("load", render);
    if (window.google?.maps) render();
    return () => script?.removeEventListener("load", render);
  }, [config, points]);

  if (loading) return <LoadingState label="Checking map configuration…" />;
  if (error) return <ErrorState message={error} />;
  if (!config?.configured) return <EmptyState title="Map unavailable" description={config?.note ?? "Google Maps is not configured."} />;
  if (!points.some((point) => point.latitude !== null && point.longitude !== null)) return <EmptyState title={emptyLabel} description="Valid coordinates have not been provided by registered records." />;
  return <div ref={container} className="h-[22rem] w-full rounded-xl border border-zinc-200" aria-label="Registered location map" />;
}
