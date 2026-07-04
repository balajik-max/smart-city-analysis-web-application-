import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "../lib/api";
import { listDatasets } from "../lib/datasets";
import { Badge, Card } from "../components/ui";
import { severityColor, severityLabel, statusColor, statusLabel } from "../lib/theme";
import { useTheme } from "../context/ThemeContext";

interface Summary {
  total: number;
  active: number;
  resolved: number;
  high_priority: number;
}

interface WardStat {
  ward: string;
  count: number;
}

interface MonthlyTrendPoint {
  month: string;
  detected: number;
  resolved: number;
}

interface CategoryStat {
  category: string;
  count: number;
}

interface HealthScore {
  score: number | null;
  breakdown: Record<string, number | null>;
}

interface ResponseTimes {
  avg_response_hours: number | null;
  avg_resolution_hours: number | null;
  responded_count: number;
  resolved_count: number;
}

interface FeatureListItem {
  id: string;
  category: string | null;
  severity: number | null;
  status: string;
  ward: string | null;
  file_type: string;
  created_at: string;
}

interface FeatureListResponse {
  total: number;
  page: number;
  page_size: number;
  items: FeatureListItem[];
}

const CATEGORY_PALETTE = ["#3b82f6", "#22c55e", "#eab308", "#ef4444", "#a855f7", "#06b6d4", "#f97316", "#ec4899", "#84cc16", "#64748b"];

function SummaryCard({ label, value, accent }: { label: string; value: number | string; accent?: string }) {
  return (
    <Card className="p-4">
      <div
        className={accent ? "text-3xl font-bold" : "text-3xl font-bold text-slate-900 dark:text-slate-100"}
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
      <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{label}</div>
    </Card>
  );
}

export default function DashboardPage() {
  const { theme } = useTheme();
  const chartGrid = theme === "dark" ? "#1f2430" : "#e2e8f0";
  const chartText = theme === "dark" ? "#8b93a7" : "#64748b";
  const tooltipStyle = {
    contentStyle:
      theme === "dark"
        ? { background: "#12161f", border: "1px solid #232838", borderRadius: 8, color: "#e5e7eb" }
        : { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, color: "#0f172a" },
    labelStyle: { color: chartText },
  };

  const [summary, setSummary] = useState<Summary | null>(null);
  const [wardStats, setWardStats] = useState<WardStat[]>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrendPoint[]>([]);
  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [healthScore, setHealthScore] = useState<HealthScore | null>(null);
  const [responseTimes, setResponseTimes] = useState<ResponseTimes | null>(null);
  const [datasetCount, setDatasetCount] = useState<number | null>(null);
  const [features, setFeatures] = useState<FeatureListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<Summary>("/dashboard/summary"),
      apiFetch<WardStat[]>("/dashboard/ward-stats"),
      apiFetch<MonthlyTrendPoint[]>("/dashboard/monthly-trend"),
      apiFetch<CategoryStat[]>("/dashboard/category-stats"),
      apiFetch<HealthScore>("/dashboard/health-score"),
      apiFetch<ResponseTimes>("/dashboard/response-times"),
      apiFetch<FeatureListResponse>("/dashboard/features-list?page=1&page_size=20"),
      listDatasets(),
    ])
      .then(([s, w, m, c, h, rt, f, datasets]) => {
        setSummary(s);
        setWardStats(w);
        setMonthlyTrend(m);
        setCategoryStats(c);
        setHealthScore(h);
        setResponseTimes(rt);
        setFeatures(f);
        setDatasetCount(datasets.length);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard"));
  }, []);

  const responseRate =
    summary && summary.total > 0 && responseTimes
      ? Math.round((responseTimes.responded_count / summary.total) * 100)
      : null;

  return (
    <div className="h-full overflow-y-auto p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-500">Analytics</div>
        <h1 className="mb-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Municipal Performance Overview
        </h1>
        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
          Real-time metrics across wards, categories, and resolution timelines.
        </p>
        {error && (
          <div className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {summary && (
          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryCard label="Total surveys" value={datasetCount ?? "—"} />
            <SummaryCard label="Total features" value={summary.total} />
            <SummaryCard label="Resolved" value={summary.resolved} accent="#22c55e" />
            <SummaryCard label="High priority" value={summary.high_priority} accent="#ef4444" />
            {healthScore?.score != null && (
              <SummaryCard label="Health score" value={healthScore.score} accent="#3b82f6" />
            )}
            {responseRate != null && <SummaryCard label="Response rate" value={`${responseRate}%`} accent="#a855f7" />}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="flex h-80 flex-col p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Detected vs resolved</h3>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis dataKey="month" stroke={chartText} fontSize={12} />
                  <YAxis allowDecimals={false} stroke={chartText} fontSize={12} />
                  <Tooltip {...tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12, color: chartText }} />
                  <Line type="monotone" dataKey="detected" name="Detected" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="flex h-80 flex-col p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Findings by category</h3>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip {...tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, color: chartText }} />
                  <Pie
                    data={categoryStats}
                    dataKey="count"
                    nameKey="category"
                    innerRadius="45%"
                    outerRadius="75%"
                    paddingAngle={2}
                  >
                    {categoryStats.map((entry, i) => (
                      <Cell key={entry.category} fill={CATEGORY_PALETTE[i % CATEGORY_PALETTE.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        <Card className="mb-6 flex h-64 flex-col p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Ward-wise distribution</h3>
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wardStats}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                <XAxis dataKey="ward" stroke={chartText} fontSize={12} />
                <YAxis allowDecimals={false} stroke={chartText} fontSize={12} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
            All features {features && `(${features.total})`}
          </h3>
          {features && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                    <th className="pb-2 pr-4 font-medium">Ward</th>
                    <th className="pb-2 pr-4 font-medium">Category</th>
                    <th className="pb-2 pr-4 font-medium">Severity</th>
                    <th className="pb-2 pr-4 font-medium">Status</th>
                    <th className="pb-2 pr-4 font-medium">File type</th>
                    <th className="pb-2 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {features.items.map((f) => (
                    <tr key={f.id} className="border-b border-slate-100 dark:border-slate-900">
                      <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">{f.ward ?? "—"}</td>
                      <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">{f.category ?? "—"}</td>
                      <td className="py-2 pr-4">
                        <Badge color={severityColor(f.severity)}>{severityLabel(f.severity)}</Badge>
                      </td>
                      <td className="py-2 pr-4">
                        <Badge color={statusColor(f.status)}>{statusLabel(f.status)}</Badge>
                      </td>
                      <td className="py-2 pr-4 uppercase text-slate-500 dark:text-slate-400">{f.file_type}</td>
                      <td className="py-2 text-slate-500 dark:text-slate-400">
                        {new Date(f.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
