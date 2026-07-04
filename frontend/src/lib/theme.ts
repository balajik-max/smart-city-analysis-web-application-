export function severityLabel(severity: number | null): string {
  if (severity == null) return "Unclassified";
  if (severity >= 5) return "Critical";
  if (severity >= 4) return "High";
  if (severity >= 2) return "Medium";
  return "Low";
}

export function severityColor(severity: number | null): string {
  if (severity == null) return "#64748b"; // slate-500
  if (severity >= 5) return "#ef4444"; // red-500
  if (severity >= 4) return "#f97316"; // orange-500
  if (severity >= 2) return "#eab308"; // yellow-500
  return "#3b82f6"; // blue-500
}

export function statusColor(status: string): string {
  switch (status) {
    case "resolved":
      return "#22c55e"; // green-500
    case "reviewing":
      return "#eab308"; // yellow-500
    case "rejected":
      return "#64748b"; // slate-500
    default:
      return "#ef4444"; // open -> red-500
  }
}

export function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}
