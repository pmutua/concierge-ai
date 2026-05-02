"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";
import { Card, Badge } from "@/components/ui";
import { timeAgo } from "@/lib/utils";

/** Renders JSON metadata as readable key-value pills */
function MetadataCell({ metadata, parsed }: { metadata: string; parsed: Record<string, unknown> }) {
  const entries = Object.entries(parsed).filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (entries.length === 0) {
    // Fallback for non-JSON or empty
    const text = metadata?.slice(0, 100) || "—";
    return <span className="text-muted-foreground">{text}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([key, val]) => (
        <span
          key={key}
          className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px]"
        >
          <span className="font-medium text-gray-600">{key}:</span>
          <span className="text-gray-900">{String(val)}</span>
        </span>
      ))}
    </div>
  );
}

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    api
      .getAuditLog({ limit: 100 })
      .then((r) => setEntries(r.entries))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = entries.filter(
    (e) =>
      e.action.toLowerCase().includes(filter.toLowerCase()) ||
      e.tenant_id.toLowerCase().includes(filter.toLowerCase()) ||
      e.resource_type.toLowerCase().includes(filter.toLowerCase())
  );

  if (loading) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Audit Log</h1>
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-12 rounded-lg border border-border bg-white animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Audit Log</h1>
        <Card className="text-danger">{error}</Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">
          Audit Log{" "}
          <span className="text-muted font-normal text-base">
            ({entries.length})
          </span>
        </h1>
      </div>

      <input
        type="text"
        placeholder="Filter by action, tenant, or resource..."
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="w-full rounded-lg border border-border bg-white px-4 py-2 text-sm mb-4 outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
      />

      <Card className="p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface">
              <th className="text-left p-3 font-medium text-muted">Time</th>
              <th className="text-left p-3 font-medium text-muted">Tenant</th>
              <th className="text-left p-3 font-medium text-muted">Actor</th>
              <th className="text-left p-3 font-medium text-muted">Action</th>
              <th className="text-left p-3 font-medium text-muted">
                Resource
              </th>
              <th className="text-left p-3 font-medium text-muted">
                Details
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((entry) => {
              let meta: Record<string, unknown> = {};
              try {
                meta = JSON.parse(entry.metadata);
              } catch {
                /* ignore */
              }
              return (
                <tr key={entry.id} className="hover:bg-surface/50">
                  <td className="p-3 text-muted whitespace-nowrap">
                    {timeAgo(entry.created_at)}
                  </td>
                  <td className="p-3">
                    <span className="font-mono text-xs">
                      {entry.tenant_name || entry.tenant_id}
                    </span>
                  </td>
                  <td className="p-3">
                    <Badge>{entry.actor_type}</Badge>
                  </td>
                  <td className="p-3 font-medium">{entry.action}</td>
                  <td className="p-3">
                    <Badge variant="default">{entry.resource_type}</Badge>
                  </td>
                  <td className="p-3 text-xs text-muted max-w-xs">
                    <MetadataCell metadata={entry.metadata} parsed={meta} />
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted">
                  No audit entries found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
