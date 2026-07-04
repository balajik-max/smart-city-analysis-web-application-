import { useEffect, useState } from "react";
import type { MapGeoJSONFeature } from "maplibre-gl";
import MapView from "../components/MapView";
import DatasetSidebar from "../components/DatasetSidebar";
import FeatureDetailPanel from "../components/FeatureDetailPanel";
import { Badge, EmptyState, SectionLabel } from "../components/ui";
import { severityColor, severityLabel, statusColor, statusLabel } from "../lib/theme";
import { apiFetch } from "../lib/api";

interface FeatureListItem {
  id: string;
  category: string | null;
  severity: number | null;
  status: string;
  attributes: Record<string, unknown>;
  ward: string | null;
  file_type: string;
  created_at: string;
}

function toMapFeature(item: FeatureListItem): MapGeoJSONFeature {
  return {
    type: "Feature",
    id: item.id,
    properties: {
      category: item.category,
      severity: item.severity,
      status: item.status,
      attributes: item.attributes,
      created_at: item.created_at,
    },
    geometry: { type: "Point", coordinates: [0, 0] },
  } as unknown as MapGeoJSONFeature;
}

export default function CommandCenterPage() {
  const [selectedFeature, setSelectedFeature] = useState<MapGeoJSONFeature | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [items, setItems] = useState<FeatureListItem[]>([]);
  const [total, setTotal] = useState(0);

  const refreshList = () => {
    apiFetch<{ total: number; items: FeatureListItem[] }>("/dashboard/features-list?page=1&page_size=50")
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    refreshList();
  }, [refreshToken]);

  const handleChanged = () => setRefreshToken((t) => t + 1);

  return (
    <div className="flex h-full">
      <div className="flex w-80 flex-shrink-0 flex-col gap-4 overflow-hidden border-r border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="max-h-[45%] overflow-hidden">
          <DatasetSidebar onDatasetsChanged={handleChanged} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <SectionLabel>Survey Findings ({total})</SectionLabel>
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {items.length === 0 && <EmptyState>No survey findings yet — upload a dataset to get started.</EmptyState>}
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedFeature(toMapFeature(item))}
                className={`w-full rounded-lg border p-2.5 text-left text-sm transition-colors ${
                  selectedFeature?.id === item.id
                    ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {item.category ?? (item.attributes?.name as string) ?? "Untitled finding"}
                  </span>
                  <Badge color={severityColor(item.severity)}>{severityLabel(item.severity)}</Badge>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                  <Badge color={statusColor(item.status)}>{statusLabel(item.status)}</Badge>
                  {item.ward && <span>{item.ward}</span>}
                  <span>{item.file_type}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative flex-1">
        <MapView
          onFeatureClick={setSelectedFeature}
          selectedFeatureId={selectedFeature ? String(selectedFeature.id) : null}
          refreshToken={refreshToken}
        />
      </div>

      {selectedFeature && (
        <FeatureDetailPanel
          key={String(selectedFeature.id)}
          feature={selectedFeature}
          onClose={() => setSelectedFeature(null)}
          onChanged={handleChanged}
        />
      )}
    </div>
  );
}
