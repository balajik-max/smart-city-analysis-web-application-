import { useState } from "react";
import { apiFetch, ApiError } from "../lib/api";
import { Button, Select } from "./ui";

interface AIResponse {
  answer: string;
  grounded_row_count: number;
}

type Mode = "ask" | "summarize" | "prioritize";

const MODE_LABEL: Record<Mode, string> = {
  ask: "Ask a question",
  summarize: "Summarize findings",
  prioritize: "Prioritize open issues",
};

export default function AIAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("ask");
  const [question, setQuestion] = useState("");
  const [ward, setWard] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [groundedRowCount, setGroundedRowCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    setError(null);
    setAnswer(null);
    try {
      const wardFilter = ward.trim() || undefined;
      const path = mode === "ask" ? "/ai/ask" : mode === "summarize" ? "/ai/summarize" : "/ai/prioritize";
      const body = mode === "ask" ? { question, ward: wardFilter } : { ward: wardFilter };
      const res = await apiFetch<AIResponse>(path, { method: "POST", body: JSON.stringify(body) });
      setAnswer(res.answer);
      setGroundedRowCount(res.grounded_row_count);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "AI request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="flex max-h-[70vh] w-96 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">AI Assistant</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Grounded in real survey data only</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <div className="mb-2 flex flex-wrap gap-2">
              <Select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className="text-xs">
                {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                  </option>
                ))}
              </Select>
              <input
                placeholder="Ward (optional)"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {mode === "ask" && (
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. What are the most common drainage issues?"
                rows={2}
                className="mb-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={submit}
              disabled={loading || (mode === "ask" && !question.trim())}
              className="w-full"
            >
              {loading ? "Asking..." : "Submit"}
            </Button>

            {error && (
              <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/50 dark:text-red-300">
                {error}
                {error.includes("ANTHROPIC_API_KEY") && (
                  <div className="mt-1 text-[11px] text-red-500 dark:text-red-400">
                    Set ANTHROPIC_API_KEY in the backend to enable this.
                  </div>
                )}
              </div>
            )}

            {answer && (
              <div className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                {answer}
                <div className="mt-2 text-[11px] text-slate-500">Grounded in {groundedRowCount} real row(s).</div>
              </div>
            )}
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen(!open)}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-500"
        title="AI Assistant"
      >
        {open ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
          </svg>
        )}
      </button>
    </div>
  );
}
