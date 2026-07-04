import { apiFetch } from "./api";

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Comment {
  id: string;
  user_id: string | null;
  body: string;
  created_at: string;
}

export interface ReviewItem {
  id: string;
  feature_id: string;
  assigned_to: string | null;
  priority: number | null;
  due_date: string | null;
  resolution_notes: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  comments: Comment[];
}

export interface ActivityEntry {
  id: string;
  feature_id: string | null;
  user_id: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export function listUsers(): Promise<UserSummary[]> {
  return apiFetch<UserSummary[]>("/auth/users");
}

export function getReviewForFeature(featureId: string): Promise<ReviewItem | null> {
  return apiFetch<ReviewItem | null>(`/features/${featureId}/review`);
}

export function assignReview(featureId: string, assignedTo: string, priority: number): Promise<unknown> {
  return apiFetch(`/features/${featureId}/review`, {
    method: "POST",
    body: JSON.stringify({ assigned_to: assignedTo, priority }),
  });
}

export function updateFeatureStatus(featureId: string, status: string): Promise<unknown> {
  return apiFetch(`/features/${featureId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function addComment(reviewItemId: string, body: string): Promise<unknown> {
  return apiFetch(`/review-items/${reviewItemId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function updateReviewItem(
  reviewItemId: string,
  body: { priority?: number; resolution_notes?: string; status?: string },
): Promise<unknown> {
  return apiFetch(`/review-items/${reviewItemId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchActivityLog(featureId: string): Promise<ActivityEntry[]> {
  return apiFetch<ActivityEntry[]>(`/activity-log?feature_id=${featureId}`);
}

export function recommendAction(featureId: string): Promise<{ answer: string; grounded_row_count: number }> {
  return apiFetch(`/ai/recommend/${featureId}`, { method: "POST" });
}
