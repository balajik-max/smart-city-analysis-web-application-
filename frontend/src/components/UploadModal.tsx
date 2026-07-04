import { useState } from "react";
import { Button, Input } from "./ui";
import { uploadDataset } from "../lib/datasets";

interface UploadModalProps {
  onClose: () => void;
  onUploaded: () => void;
}

export default function UploadModal({ onClose, onUploaded }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [ward, setWard] = useState("");
  const [surveyDate, setSurveyDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Choose a file to upload");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await uploadDataset({ file, name, ward: ward || undefined, surveyDate: surveyDate || undefined });
      onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-slate-100">Upload survey dataset</h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Shapefile (as .zip), GeoJSON, CSV, or Excel. Processing happens in the background.
        </p>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Dataset name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required className="w-full" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Ward (optional)
              </label>
              <Input value={ward} onChange={(e) => setWard(e.target.value)} className="w-full" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Survey date (optional)
              </label>
              <Input type="date" value={surveyDate} onChange={(e) => setSurveyDate(e.target.value)} className="w-full" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">File</label>
            <input
              type="file"
              accept=".zip,.geojson,.json,.csv,.xlsx,.xls,.tif,.tiff,.dwg,.dxf,.pdf,.jpg,.jpeg,.png,.mp4,.mov"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200"
              required
            />
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Uploading..." : "Upload"}
          </Button>
        </div>
      </form>
    </div>
  );
}
