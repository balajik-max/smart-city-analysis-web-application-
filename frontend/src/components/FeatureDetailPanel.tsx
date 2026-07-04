import { useEffect, useState } from "react";
import type { MapGeoJSONFeature } from "maplibre-gl";
import { Badge, Button, Select, Spinner } from "./ui";
import { severityColor, severityLabel, statusColor, statusLabel } from "../lib/theme";
import {
  addComment,
  assignReview,
  getReviewForFeature,
  listUsers,
  recommendAction,
  updateFeatureStatus,
  type ReviewItem,
  type UserSummary,
} from "../lib/review";
import { useAuth } from "../context/AuthContext";

interface FeatureProperties {
  dataset_id: string | null;
  category: string | null;
  severity: number | null;
  status: string;
  attributes: string | Record<string, unknown>;
  created_at: string;
}

function parseAttributes(raw: string | Record<string, unknown>): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw ?? {};
}

type Tab = "review" | "discussion" | "ai";

interface FeatureDetailPanelProps {
  feature: MapGeoJSONFeature;
  onClose: () => void;
  onChanged: () => void;
}

function ProgressStages({
  reportedAt,
  respondedAt,
  resolvedAt,
}: {
  reportedAt: string;
  respondedAt: string | null | undefined;
  resolvedAt: string | null | undefined;
}) {
  const stages = [
    { label: "Reported", at: reportedAt, done: true },
    { label: "Responded", at: respondedAt, done: !!respondedAt },
    { label: "Resolved", at: resolvedAt, done: !!resolvedAt },
  ];
  return (
    <div className="flex items-center">
      {stages.map((s, i) => (
        <div key={s.label} className="flex flex-1 items-center last:flex-none">
          <div className="flex flex-col items-center gap-1">
            <div
              className={`h-2.5 w-2.5 rounded-full ${s.done ? "bg-blue-500" : "bg-slate-300 dark:bg-slate-700"}`}
            />
            <div className="text-center text-[10px] text-slate-500 dark:text-slate-400">
              <div>{s.label}</div>
              {s.at && <div className="text-slate-400 dark:text-slate-500">{new Date(s.at).toLocaleDateString()}</div>}
            </div>
          </div>
          {i < stages.length - 1 && (
            <div className={`mx-1 h-0.5 flex-1 ${stages[i + 1].done ? "bg-blue-500" : "bg-slate-200 dark:bg-slate-800"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

export default function FeatureDetailPanel({ feature, onClose, onChanged }: FeatureDetailPanelProps) {
  const { user } = useAuth();
  const featureId = String(feature.id);
  const props = feature.properties as unknown as FeatureProperties;
  const attributes = parseAttributes(props.attributes);

  const [tab, setTab] = useState<Tab>("review");
  const [status, setStatus] = useState(props.status);
  const [review, setReview] = useState<ReviewItem | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [assignTo, setAssignTo] = useState("");
  const [priority, setPriority] = useState(3);
  const [comment, setComment] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStatus(props.status);
    setTab("review");
    setAiAnswer(null);
    setAiError(null);
    getReviewForFeature(featureId).then(setReview).catch(() => setReview(null));
    listUsers().then(setUsers).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featureId]);

  const handleStatusChange = async (next: string) => {
    setBusy(true);
    try {
      await updateFeatureStatus(featureId, next);
      setStatus(next);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async () => {
    if (!assignTo) return;
    setBusy(true);
    try {
      await assignReview(featureId, assignTo, priority);
      const updated = await getReviewForFeature(featureId);
      setReview(updated);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleComment = async () => {
    if (!review || !comment.trim()) return;
    setBusy(true);
    try {
      await addComment(review.id, comment);
      setComment("");
      const updated = await getReviewForFeature(featureId);
      setReview(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleRecommend = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiAnswer(null);
    try {
      const res = await recommendAction(featureId);
      setAiAnswer(res.answer);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI request failed");
    } finally {
      setAiLoading(false);
    }
  };

  const assignedUser = users.find((u) => u.id === review?.assigned_to);
  const architects = users.filter((u) => u.role === "architect" || u.role === "admin");

  return (
    <div className="flex h-full w-96 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">Feature</div>
          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">{featureId.slice(0, 8)}</div>
        </div>
        <button
          onClick={onClose}
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          ✕
        </button>
      </div>

      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="mb-2 flex flex-wrap gap-2">
          <Badge color={severityColor(props.severity)}>{severityLabel(props.severity)}</Badge>
          <Badge color={statusColor(status)}>{statusLabel(status)}</Badge>
          {props.category && <Badge color="#64748b">{props.category}</Badge>}
        </div>
        <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
          {Object.entries(attributes)
            .filter(([k]) => !["category", "severity"].includes(k.toLowerCase()))
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <span className="text-slate-500">{k}</span>
                <span className="truncate text-slate-700 dark:text-slate-300">{String(v)}</span>
              </div>
            ))}
        </div>
      </div>

      <div className="flex border-b border-slate-200 text-sm dark:border-slate-800">
        {(["review", "discussion", "ai"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 px-3 py-2.5 font-medium capitalize transition-colors ${
              tab === t
                ? "border-b-2 border-blue-500 text-blue-600 dark:text-blue-400"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t === "ai" ? "AI Report" : t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {tab === "review" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Status</label>
              <Select value={status} disabled={busy} onChange={(e) => handleStatusChange(e.target.value)} className="w-full">
                <option value="open">Open</option>
                <option value="reviewing">Reviewing</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </Select>
            </div>

            {review ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-900/60">
                <div className="text-slate-500 dark:text-slate-400">
                  Assigned to <span className="text-slate-800 dark:text-slate-200">{assignedUser?.name ?? "—"}</span>
                </div>
                <div className="mt-1 text-slate-500 dark:text-slate-400">
                  Priority <span className="text-slate-800 dark:text-slate-200">{review.priority}</span>
                </div>
                {review.resolved_at && (
                  <div className="mt-1 text-xs text-green-600 dark:text-green-400">
                    Resolved {new Date(review.resolved_at).toLocaleString()}
                  </div>
                )}
              </div>
            ) : (
              user?.role === "admin" && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Assign to architect</div>
                  <Select value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className="w-full">
                    <option value="">Select architect...</option>
                    {architects.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                  <Select value={priority} onChange={(e) => setPriority(Number(e.target.value))} className="w-full">
                    {[1, 2, 3, 4, 5].map((p) => (
                      <option key={p} value={p}>
                        Priority {p}
                      </option>
                    ))}
                  </Select>
                  <Button variant="primary" size="sm" onClick={handleAssign} disabled={!assignTo || busy} className="w-full">
                    Assign
                  </Button>
                </div>
              )
            )}
          </div>
        )}

        {tab === "discussion" && (
          <div className="flex h-full flex-col gap-3">
            <div className="flex-1 space-y-2 overflow-y-auto">
              {!review && <div className="text-sm text-slate-500">Assign this issue to start a discussion.</div>}
              {review?.comments.length === 0 && <div className="text-sm text-slate-500">No comments yet.</div>}
              {review?.comments.map((c) => (
                <div key={c.id} className="rounded-lg bg-slate-50 p-2.5 text-sm dark:bg-slate-900/60">
                  <div className="text-slate-800 dark:text-slate-200">{c.body}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{new Date(c.created_at).toLocaleString()}</div>
                </div>
              ))}
            </div>
            {review && (
              <div className="flex gap-2">
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment... use @email to notify someone"
                  rows={2}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <Button variant="primary" size="sm" onClick={handleComment} disabled={busy || !comment.trim()}>
                  Send
                </Button>
              </div>
            )}
          </div>
        )}

        {tab === "ai" && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Generate an engineering recommendation grounded in this feature's real data.
            </p>
            <Button variant="primary" size="sm" onClick={handleRecommend} disabled={aiLoading}>
              {aiLoading ? (
                <>
                  <Spinner className="h-3.5 w-3.5" /> Thinking...
                </>
              ) : (
                "Generate AI recommendation"
              )}
            </Button>
            {aiError && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-300">
                {aiError}
                {aiError.includes("ANTHROPIC_API_KEY") && (
                  <div className="mt-1 text-xs text-red-500 dark:text-red-400">
                    Set ANTHROPIC_API_KEY in the backend to enable this.
                  </div>
                )}
              </div>
            )}
            {aiAnswer && (
              <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                {aiAnswer}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
