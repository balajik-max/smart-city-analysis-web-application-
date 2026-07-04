import { API_BASE, apiFetch, getToken } from "./api";

export interface DatasetSummary {
  id: string;
  name: string;
  file_type: string;
  original_filename: string;
  ward: string | null;
  survey_date: string | null;
  status: "processing" | "ready" | "failed" | string;
  error_message: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export function listDatasets(): Promise<DatasetSummary[]> {
  return apiFetch<DatasetSummary[]>("/datasets");
}

export function getDataset(id: string): Promise<DatasetSummary> {
  return apiFetch<DatasetSummary>(`/datasets/${id}`);
}

export function deleteDataset(id: string): Promise<void> {
  return apiFetch<void>(`/datasets/${id}`, { method: "DELETE" });
}

export interface UploadDatasetInput {
  file: File;
  name: string;
  ward?: string;
  surveyDate?: string;
}

export async function uploadDataset(input: UploadDatasetInput): Promise<{ id: string; status: string; file_type: string }> {
  const form = new FormData();
  form.append("file", input.file);
  form.append("name", input.name);
  if (input.ward) form.append("ward", input.ward);
  if (input.surveyDate) form.append("survey_date", input.surveyDate);

  const token = getToken();
  const res = await fetch(`${API_BASE}/datasets/upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail ?? `Upload failed (${res.status})`);
  }
  return res.json();
}
