"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { ErrorEntry, ErrorSummary } from "@/lib/types";
import { Card, StatCard, Badge } from "@/components/ui";

const severityColor: Record<string, "error" | "warning" | "default"> = {
  critical: "error",
  error: "error",
  warning: "warning",
};

export default function ErrorsPage() {
  const [summaryData, setSummaryData] = useState<ErrorSummary[]>([]);
  const [recent, setRecent] = useState<ErrorEntry[]>([]);
  const [hours, setHours] = useState(24);
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getErrors(hours, severityFilter || undefined)
      .then((d) => {
        setSummaryData(d.summary);
        setRecent(d.recent);
      })
      .finally(() => setLoading(false));
  }, [hours, severityFilter]);

  const totalErrors = summaryData.reduce((acc, s) => acc + s.count, 0);
  const criticals = summaryData
    .filter((s) => s.severity === "critical")
    .reduce((a, s) => a + s.count, 0);
  const errors = summaryData
    .filter((s) => s.severity === "error")
    .reduce((a, s) => a + s.count, 0);
  const warnings = summaryData
    .filter((s) => s.severity === "warning")
    .reduce((a, s) => a + s.count, 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Errors</h1>
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-surface animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Errors</h1>
        <div className="flex gap-2">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Severity filter"
            className="rounded-lg border border-border px-3 py-1.5 text-sm"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="error">Error</option>
            <option value="warning">Warning</option>
          </select>
          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            aria-label="Time range"
            className="rounded-lg border border-border px-3 py-1.5 text-sm"
          >
            <option value={1}>Last 1 hour</option>
            <option value={6}>Last 6 hours</option>
            <option value={24}>Last 24 hours</option>
            <option value={72}>Last 3 days</option>
            <option value={168}>Last 7 days</option>
          </select>
        </div>
      </div>

      {/* Severity KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total" value={totalErrors} />
        <StatCard label="Critical" value={criticals} />
        <StatCard label="Errors" value={errors} />
        <StatCard label="Warnings" value={warnings} />
      </div>

      {/* By Category */}
      {summaryData.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold mb-4">By Category</h2>
          <div className="space-y-2">
            {summaryData.map((s, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
              >
                <div className="flex items-center gap-3">
                  <Badge variant={severityColor[s.severity] ?? "default"}>
                    {s.severity}
                  </Badge>
                  <span className="text-sm font-medium">{s.category}</span>
                </div>
                <span className="text-sm font-bold">{s.count}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Errors */}
      <Card>
        <h2 className="text-lg font-semibold mb-4">Recent Errors</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">No errors recorded in this period.</p>
        ) : (
          <div className="space-y-3">
            {recent.map((err) => (
              <div
                key={err.id}
                className="rounded-lg border border-border p-4 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <Badge variant={severityColor[err.severity] ?? "default"}>
                    {err.severity}
                  </Badge>
                  <span className="text-xs text-muted">{err.category}</span>
                  <span className="text-xs text-muted ml-auto">
                    {new Date(err.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm">{err.message}</p>
                {err.tenant_id && (
                  <p className="text-xs text-muted">
                    Tenant: {err.tenant_id}
                    {err.domain_id ? ` / ${err.domain_id}` : ""}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
