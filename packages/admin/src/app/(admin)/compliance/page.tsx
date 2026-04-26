"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { DataSubjectRequest, BreachRecord } from "@/lib/types";
import { Card, StatCard, Badge } from "@/components/ui";

type Tab = "dsar" | "breaches" | "retention";

export default function CompliancePage() {
  const [tab, setTab] = useState<Tab>("dsar");
  const [loading, setLoading] = useState(true);

  // DSAR state
  const [pendingCount, setPendingCount] = useState(0);
  const [dsarRecent, setDsarRecent] = useState<DataSubjectRequest[]>([]);
  const [processing, setProcessing] = useState<string | null>(null);

  // Breach state
  const [breaches, setBreaches] = useState<BreachRecord[]>([]);

  // Retention state
  const [retention, setRetention] = useState<Array<{ data_type: string; retention_days: number; description: string }>>([]);

  const loadDSARs = () => {
    setLoading(true);
    api.getPlatformDSARs()
      .then((d) => { setPendingCount(d.pendingCount ?? 0); setDsarRecent(d.requests ?? []); })
      .finally(() => setLoading(false));
  };

  const loadBreaches = () => {
    setLoading(true);
    api.getBreaches()
      .then((d) => setBreaches(d.breaches ?? []))
      .finally(() => setLoading(false));
  };

  const loadRetention = () => {
    setLoading(true);
    api.getRetentionSchedule()
      .then((d) => setRetention(d.schedule ?? []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (tab === "dsar") loadDSARs();
    else if (tab === "breaches") loadBreaches();
    else loadRetention();
  }, [tab]);

  const handleProcess = async (tenantId: string, requestId: string, action: string) => {
    setProcessing(requestId);
    try {
      await api.processDSAR(tenantId, requestId, action);
      loadDSARs();
    } catch {
      // silent
    } finally {
      setProcessing(null);
    }
  };

  const statusVariant = (s: string): "default" | "success" | "warning" | "danger" => {
    switch (s) {
      case "pending": return "warning";
      case "processing": return "default";
      case "completed": return "success";
      case "rejected": return "danger";
      default: return "default";
    }
  };

  const sevVariant = (s: string): "default" | "success" | "warning" | "danger" => {
    switch (s) {
      case "critical": return "danger";
      case "high": return "danger";
      case "medium": return "warning";
      default: return "default";
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "dsar", label: "Data Subject Requests" },
    { key: "breaches", label: "Breach Registry" },
    { key: "retention", label: "Retention Schedule" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">KDPA Compliance</h1>
        <div className="text-xs text-muted">Kenya Data Protection Act, 2019</div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg bg-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-md px-4 py-1.5 text-sm transition-colors ${
              tab === t.key ? "bg-white font-medium shadow-sm" : "text-muted hover:text-primary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="grid grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-surface animate-pulse" />
          ))}
        </div>
      )}

      {/* DSAR Tab */}
      {!loading && tab === "dsar" && (
        <>
          <div className="grid grid-cols-3 gap-4">
            <StatCard label="Total Requests" value={dsarRecent.length} accent="accent" />
            <StatCard label="Pending" value={pendingCount} accent="warning" />
            <StatCard label="Completed" value={dsarRecent.filter((r) => r.status === "completed").length} accent="success" />
          </div>

          <Card>
            <h2 className="text-lg font-semibold mb-4">Recent Requests</h2>
            {dsarRecent.length === 0 ? (
              <div className="text-sm text-muted py-8 text-center">No data subject requests yet</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted">
                      <th className="pb-2 font-medium">ID</th>
                      <th className="pb-2 font-medium">Type</th>
                      <th className="pb-2 font-medium">Tenant</th>
                      <th className="pb-2 font-medium">Subscriber</th>
                      <th className="pb-2 font-medium">Status</th>
                      <th className="pb-2 font-medium">Created</th>
                      <th className="pb-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {dsarRecent.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 font-mono text-xs">{r.id.slice(0, 12)}</td>
                        <td className="py-2 capitalize">{r.request_type}</td>
                        <td className="py-2 font-mono text-xs">{r.tenant_id.slice(0, 12)}</td>
                        <td className="py-2 font-mono text-xs">{r.subscriber_id.slice(0, 12)}</td>
                        <td className="py-2">
                          <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
                        </td>
                        <td className="py-2 text-muted">{new Date(r.created_at).toLocaleDateString()}</td>
                        <td className="py-2">
                          {r.status === "pending" && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleProcess(r.tenant_id, r.id, r.request_type)}
                                disabled={processing === r.id}
                                className="rounded bg-accent px-2 py-1 text-xs text-white hover:bg-accent/90 disabled:opacity-50"
                              >
                                {processing === r.id ? "..." : "Process"}
                              </button>
                            </div>
                          )}
                          {r.export_url && (
                            <a href={r.export_url} target="_blank" rel="noreferrer" className="text-xs text-accent underline">
                              Download
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {/* Breaches Tab */}
      {!loading && tab === "breaches" && (
        <Card>
          <h2 className="text-lg font-semibold mb-4">Breach Registry</h2>
          {breaches.length === 0 ? (
            <div className="text-sm text-muted py-8 text-center">No breaches recorded</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted">
                    <th className="pb-2 font-medium">Title</th>
                    <th className="pb-2 font-medium">Severity</th>
                    <th className="pb-2 font-medium">Affected</th>
                    <th className="pb-2 font-medium">ODPC Notified</th>
                    <th className="pb-2 font-medium">Reported</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {breaches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2">{b.title}</td>
                      <td className="py-2">
                        <Badge variant={sevVariant(b.severity)}>{b.severity}</Badge>
                      </td>
                      <td className="py-2">{b.affected_subscribers}</td>
                      <td className="py-2">
                        {b.odpc_notified ? (
                          <Badge variant="success">Yes</Badge>
                        ) : (
                          <Badge variant="danger">No — 72h required</Badge>
                        )}
                      </td>
                      <td className="py-2 text-muted">{new Date(b.reported_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Retention Tab */}
      {!loading && tab === "retention" && (
        <Card>
          <h2 className="text-lg font-semibold mb-4">Data Retention Schedule</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted">
                  <th className="pb-2 font-medium">Data Type</th>
                  <th className="pb-2 font-medium">Retention</th>
                  <th className="pb-2 font-medium">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {retention.map((r) => (
                  <tr key={r.data_type}>
                    <td className="py-2 font-mono text-xs">{r.data_type}</td>
                    <td className="py-2">
                      {r.retention_days >= 365
                        ? `${Math.round(r.retention_days / 365)} years`
                        : `${r.retention_days} days`}
                    </td>
                    <td className="py-2 text-muted">{r.description}</td>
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
