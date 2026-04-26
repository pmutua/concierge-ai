"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AiCallSummary, AiCallsByType, AiCallEntry } from "@/lib/types";
import { Card, StatCard, Badge } from "@/components/ui";

export default function AiCallsPage() {
  const [summary, setSummary] = useState<AiCallSummary | null>(null);
  const [byType, setByType] = useState<AiCallsByType[]>([]);
  const [recent, setRecent] = useState<AiCallEntry[]>([]);
  const [hours, setHours] = useState(24);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getAiCalls(hours)
      .then((d) => {
        setSummary(d.summary);
        setByType(d.byType);
        setRecent(d.recent);
      })
      .finally(() => setLoading(false));
  }, [hours]);

  const callTypeLabel: Record<string, string> = {
    intent_parse: "Intent Parse",
    inline_response: "Inline Response",
    sub_agent: "Sub-Agent Route",
    rag_retrieval: "RAG Retrieval",
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">AI Model Calls</h1>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-surface animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">AI Model Calls</h1>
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Total Calls" value={summary?.total ?? 0} />
        <StatCard label="Succeeded" value={summary?.succeeded ?? 0} />
        <StatCard label="Failed" value={summary?.failed ?? 0} />
        <StatCard label="Avg Latency" value={`${Math.round(summary?.avg_latency_ms ?? 0)}ms`} />
        <StatCard label="Max Latency" value={`${Math.round(summary?.max_latency_ms ?? 0)}ms`} />
      </div>

      {/* By Call Type */}
      {byType.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold mb-4">By Call Type</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {byType.map((t) => (
              <div key={t.call_type} className="rounded-lg border border-border p-4">
                <div className="text-xs text-muted mb-1">
                  {callTypeLabel[t.call_type] ?? t.call_type}
                </div>
                <div className="text-xl font-bold">{t.total}</div>
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="text-green-600">{t.succeeded} ok</span>
                  <span className="text-muted">
                    {Math.round(t.avg_latency_ms)}ms avg
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Calls */}
      <Card>
        <h2 className="text-lg font-semibold mb-4">Recent Calls</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">No AI calls recorded in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Tenant</th>
                  <th className="pb-2 text-right">Latency</th>
                  <th className="pb-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((call) => (
                  <tr key={call.id}>
                    <td className="py-2 text-xs text-muted">
                      {new Date(call.created_at).toLocaleTimeString()}
                    </td>
                    <td className="py-2">
                      {callTypeLabel[call.call_type] ?? call.call_type}
                    </td>
                    <td className="py-2 font-mono text-xs">{call.tenant_id}</td>
                    <td className="py-2 text-right">{call.latency_ms}ms</td>
                    <td className="py-2 text-right">
                      {call.success ? (
                        <Badge variant="success">OK</Badge>
                      ) : (
                        <Badge variant="error" title={call.error_message ?? ""}>
                          FAIL
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
