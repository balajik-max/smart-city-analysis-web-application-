import { useEffect, useState } from "react";
import { Badge, Button, EmptyState, SectionLabel, Spinner } from "./ui";
import { listDatasets, type DatasetSummary } from "../lib/datasets";
import UploadModal from "./UploadModal";

const STATUS_STYLE: Record<string, { color: string; label: string }> = {
  processing: { color: "#eab308", label: "Processing" },
  ready: { color: "#22c55e", label: "Ready" },
  failed: { color: "#ef4444", label: "Failed" },
};

interface DatasetSidebarProps {
  onDatasetsChanged: () => void;
}

export default function DatasetSidebar({ onDatasetsChanged }: DatasetSidebarProps) {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = () => {
    listDatasets()
      .then((data) => {
        setDatasets(data);
        onDatasetsChanged();
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!datasets.some((d) => d.status === "processing")) return;
    const t = setTimeout(refresh, 3000);
    return () => clearTimeout(t);
  }, [datasets]);

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden">
      <div className="flex items-center justify-between px-1">
        <SectionLabel>Data Sources</SectionLabel>
        <Button size="sm" variant="primary" onClick={() => setShowUpload(true)}>
          + Upload
        </Button>
      </div>
      <div className="px-1 text-sm font-medium text-slate-800 dark:text-slate-200">
        Survey datasets ({datasets.length})
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {loading && <EmptyState>Loading datasets...</EmptyState>}
        {!loading && datasets.length === 0 && <EmptyState>No datasets uploaded yet.</EmptyState>}
        {datasets.map((d) => {
          const style = STATUS_STYLE[d.status] ?? { color: "#64748b", label: d.status };
          const featureCount = (d.metadata as { feature_count?: number } | null)?.feature_count;
          return (
            <div
              key={d.id}
              className="rounded-lg border border-slate-200 bg-white p-2.5 text-sm dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-900 dark:text-slate-100">{d.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="uppercase tracking-wide">{d.file_type}</span>
                    {d.ward && <span>· {d.ward}</span>}
                    {featureCount != null && <span>· {featureCount} features</span>}
                  </div>
                </div>
                <Badge color={style.color}>
                  {d.status === "processing" && <Spinner className="mr-1 h-2.5 w-2.5" />}
                  {style.label}
                </Badge>
              </div>
              {d.status === "failed" && d.error_message && (
                <div className="mt-1.5 rounded bg-red-50 px-2 py-1 text-[11px] text-red-600 dark:bg-red-950/50 dark:text-red-300">
                  {d.error_message}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onUploaded={refresh} />}
    </div>
  );
}
