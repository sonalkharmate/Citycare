import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Report } from "../types";
import { categoryLabel, markerColor, statusLabel } from "../constants";

interface Props {
  reports: Report[];
  center?: [number, number];
  zoom?: number;
  heat?: boolean;
  height?: string;
  baseHref?: string;
  pickMode?: boolean;
  picked?: [number, number] | null;
  onPick?: (lat: number, lng: number) => void;
  onSelect?: (report: Report) => void;
}

export default function CityMap({
  reports,
  center = [18.5204, 73.8567],
  zoom = 12,
  heat = false,
  height = "480px",
  baseHref = "/issues",
  pickMode = false,
  picked = null,
  onPick,
  onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pickLayerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  const onSelectRef = useRef(onSelect);

  onPickRef.current = onPick;
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
      attributionControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    pickLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on("click", (event: L.LeafletMouseEvent) => {
      if (onPickRef.current) onPickRef.current(event.latlng.lat, event.latlng.lng);
    });

    const timer = window.setTimeout(() => map.invalidateSize(), 250);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (map) map.setView(center, zoom);
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (heat) {
      const grid = new Map<string, { lat: number; lng: number; count: number }>();
      for (const report of reports) {
        const key = `${report.lat.toFixed(3)}:${report.lng.toFixed(3)}`;
        const cell = grid.get(key);
        if (cell) {
          cell.count += 1;
          cell.lat = (cell.lat * (cell.count - 1) + report.lat) / cell.count;
          cell.lng = (cell.lng * (cell.count - 1) + report.lng) / cell.count;
        } else {
          grid.set(key, { lat: report.lat, lng: report.lng, count: 1 });
        }
      }
      const max = Math.max(1, ...[...grid.values()].map((c) => c.count));
      for (const cell of grid.values()) {
        const intensity = cell.count / max;
        const color = intensity > 0.66 ? "#a3483a" : intensity > 0.33 ? "#b9762f" : "#a7c957";
        L.circle([cell.lat, cell.lng], {
          radius: 220 + intensity * 520,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.18 + intensity * 0.32,
          interactive: false,
        }).addTo(layer);
      }
    }

    for (const report of reports) {
      const marker = L.circleMarker([report.lat, report.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: markerColor(report.status),
        fillOpacity: 0.95,
      });
      const href = `${baseHref}/${report.id}`;
      marker.bindPopup(
        `<div style="min-width:190px">
           <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#6d7a6f">${report.ticketNo}</div>
           <div style="font-weight:600;margin:2px 0 4px;font-size:13px">${escapeHtml(report.title)}</div>
           <div style="font-size:11px;color:#4a564c">${escapeHtml(categoryLabel(report.category))} · ${escapeHtml(statusLabel(report.status))}</div>
           <a href="${href}" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:#2e7d32">View report →</a>
         </div>`,
      );
      marker.on("click", () => onSelectRef.current?.(report));
      marker.addTo(layer);
    }
  }, [reports, heat, baseHref]);

  useEffect(() => {
    const layer = pickLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (picked) {
      L.marker(picked, { draggable: true })
        .addTo(layer)
        .on("dragend", (event) => {
          const { lat, lng } = (event.target as L.Marker).getLatLng();
          onPickRef.current?.(lat, lng);
        });
      mapRef.current?.setView(picked, Math.max(mapRef.current.getZoom(), 15));
    }
  }, [picked?.[0], picked?.[1]]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className={`w-full overflow-hidden rounded-2xl border border-oat dark:border-night-600 ${pickMode ? "cursor-crosshair" : ""}`}
      role="application"
      aria-label="Interactive city map of civic issues"
    />
  );
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string,
  );
}
