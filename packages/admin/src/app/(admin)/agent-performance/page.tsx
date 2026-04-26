"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AgentPerformance } from "@/lib/types";
import { Card, StatCard, Badge } from "@/components/ui";

export default function AgentPerformancePage() {
  const [data, setData] = useState<AgentPerformance | null>(null);
  const [hours, setHours] = useState(24);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getAgentPerformance(hours).then(setData).finally(() => setLoading(false));
  }, [hours]);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Agent Performance</h1>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-surface animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const o = data?.overview;
  const ai = data?.ai;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Agent Performance</h1>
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

      {/* Conversation KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Conversations" value={o?.totalConversations ?? 0} />
        <StatCard label="Auto-Resolved" value={o?.autoResolved ?? 0} />
        <StatCard label="Escalated" value={o?.escalated ?? 0} />
        <StatCard label="Resolution Rate" value={`${o?.resolutionRate ?? 0}%`} />
        <StatCard label="Avg Response" value={`${o?.avgResponseMs ?? 0}ms`} />
        <StatCard label="Avg Messages" value={o?.avgMessagesPerConvo ?? 0} />
      </div>

      {/* AI KPIs */}
      <Card>
        <h2 className="text-lg font-semibold mb-4">AI Model Performance</h2>
        <div className="grid grid-cols-3 gap-4">
          <div className="text-center">
            <div className="text-2xl font-bold">{ai?.totalCalls ?? 0}</div>
            <div className="text-xs text-muted">Total AI Calls</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{ai?.successRate ?? 0}%</div>
            <div className="text-xs text-muted">Success Rate</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{ai?.avgLatencyMs ?? 0}ms</div>
            <div className="text-xs text-muted">Avg Latency</div>
          </div>
        </div>
      </Card>

      {/* Per-Tenant Breakdown */}
      {data?.perTenant && data.perTenant.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold mb-4">Per-Tenant Performance</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="pb-2">Tenant</th>
                  <th className="pb-2 text-right">Conversations</th>
                  <th className="pb-2 text-right">Resolved</th>
                  <th className="pb-2 text-right">Escalated</th>
                  <th className="pb-2 text-right">Avg Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.perTenant.map((t) => (
                  <tr key={t.tenant_id}>
                    <td className="py-2 font-medium">{t.tenant_name || t.tenant_id}</td>
                    <td className="py-2 text-right">{t.conversations}</td>
                    <td className="py-2 text-right">
                      <Badge variant="success">{t.resolved}</Badge>
                    </td>
                    <td className="py-2 text-right">
                      <Badge variant={t.escalated > 0 ? "warning" : "default"}>{t.escalated}</Badge>
                    </td>
                    <td className="py-2 text-right">{Math.round(t.avg_response_ms)}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
