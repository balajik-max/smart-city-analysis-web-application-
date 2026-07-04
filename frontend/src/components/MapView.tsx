import { useEffect, useRef, useState } from "react";
import maplibregl, { Map as MapLibreMap, type MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection } from "geojson";
import { getToken } from "../lib/api";
import { severityColor } from "../lib/theme";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

// Davangere, Karnataka
const INITIAL_CENTER: [number, number] = [75.921, 14.4644];
const INITIAL_ZOOM = 13;

const FEATURES_SOURCE_ID = "features";
const PINS_LAYER_ID = "features-pins";
const HEATMAP_LAYER_ID = "features-heatmap";

function emptyFeatureCollection(): FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

const PIN_COLOR_EXPRESSION: maplibregl.ExpressionSpecification = [
  "case",
  ["==", ["get", "status"], "resolved"],
  "#22c55e",
  [
    "step",
    ["coalesce", ["get", "severity"], -1],
    "#64748b",
    0,
    "#3b82f6",
    2,
    "#eab308",
    4,
    "#f97316",
    5,
    "#ef4444",
  ],
];

interface MapViewProps {
  onFeatureClick?: (feature: MapGeoJSONFeature) => void;
  selectedFeatureId?: string | null;
  refreshToken?: number;
}

export default function MapView({ onFeatureClick, selectedFeatureId, refreshToken }: MapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [heatmapVisible, setHeatmapVisible] = useState(false);
  const [featureCount, setFeatureCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const refetchRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      style: {
        version: 8,
        sources: {
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "Esri World Imagery",
          },
        },
        layers: [{ id: "satellite", type: "raster", source: "satellite" }],
      },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), "top-right");

    const fetchFeaturesForCurrentView = async () => {
      const bounds = map.getBounds();
      const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(",");

      try {
        const token = getToken();
        const res = await fetch(`${API_BASE}/features?bbox=${bbox}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`Backend returned ${res.status}`);
        const data = (await res.json()) as FeatureCollection;
        const source = map.getSource(FEATURES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        source?.setData(data);
        setFeatureCount(data.features.length);
        setLastError(null);
      } catch (err) {
        setLastError(err instanceof Error ? err.message : "Failed to load features");
      }
    };
    refetchRef.current = fetchFeaturesForCurrentView;

    map.on("load", () => {
      map.addSource(FEATURES_SOURCE_ID, { type: "geojson", data: emptyFeatureCollection() });

      map.addLayer({
        id: PINS_LAYER_ID,
        type: "circle",
        source: FEATURES_SOURCE_ID,
        paint: {
          "circle-radius": 6,
          "circle-color": PIN_COLOR_EXPRESSION,
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#0a0e14",
        },
      });

      map.addLayer({
        id: HEATMAP_LAYER_ID,
        type: "heatmap",
        source: FEATURES_SOURCE_ID,
        layout: { visibility: "none" },
        paint: {
          "heatmap-weight": ["coalesce", ["get", "severity"], 1],
          "heatmap-intensity": 1,
          "heatmap-radius": 25,
          "heatmap-opacity": 0.8,
        },
      });

      map.on("click", PINS_LAYER_ID, (e) => {
        const feature = e.features?.[0];
        if (feature) onFeatureClick?.(feature);
      });
      map.on("mouseenter", PINS_LAYER_ID, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", PINS_LAYER_ID, () => {
        map.getCanvas().style.cursor = "";
      });

      fetchFeaturesForCurrentView();
    });

    map.on("moveend", fetchFeaturesForCurrentView);

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (refreshToken !== undefined) refetchRef.current();
  }, [refreshToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer(PINS_LAYER_ID)) return;
    map.setPaintProperty(PINS_LAYER_ID, "circle-radius", [
      "case",
      ["==", ["id"], selectedFeatureId ?? ""],
      10,
      6,
    ]);
  }, [selectedFeatureId]);

  const toggleHeatmap = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !heatmapVisible;
    map.setLayoutProperty(HEATMAP_LAYER_ID, "visibility", next ? "visible" : "none");
    map.setLayoutProperty(PINS_LAYER_ID, "visibility", next ? "none" : "visible");
    setHeatmapVisible(next);
  };

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainerRef} className="h-full w-full" />

      <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/90 p-1 text-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <button
          onClick={() => heatmapVisible && toggleHeatmap()}
          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${!heatmapVisible ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
        >
          Pins
        </button>
        <button
          onClick={() => !heatmapVisible && toggleHeatmap()}
          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${heatmapVisible ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
        >
          Heatmap
        </button>
        <span className="px-2 text-slate-500 dark:text-slate-400">{featureCount} in view</span>
      </div>

      {lastError && (
        <div className="absolute left-3 top-14 rounded-lg border border-red-200 bg-red-50/95 px-3 py-2 text-xs text-red-600 dark:border-red-800 dark:bg-red-950/90 dark:text-red-300">
          {lastError}
        </div>
      )}

      <div className="absolute bottom-6 left-3 rounded-lg border border-slate-200 bg-white/90 p-3 text-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-1.5 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Severity
        </div>
        {[
          { label: "Critical", severity: 5 },
          { label: "High", severity: 4 },
          { label: "Medium", severity: 2 },
          { label: "Low", severity: 1 },
          { label: "Resolved", severity: null, resolved: true },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-2 py-0.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: item.resolved ? "#22c55e" : severityColor(item.severity) }}
            />
            <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
