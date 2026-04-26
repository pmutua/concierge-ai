"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { SystemHealth } from "@/lib/types";
import { Card, Badge } from "@/components/ui";
import { RefreshCw } from "lucide-react";

export default function HealthPage() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api
      .getSystemHealth()
      .then((r) => setHealth(r))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">System Health</h1>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-sm hover:bg-surface disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && !health && (
        <Card className="text-danger">{error}</Card>
      )}

      {health && (
        <div className="grid md:grid-cols-3 gap-6">
          <Card>
            <h2 className="text-sm font-semibold mb-3">Worker</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd>
                  <Badge
                    variant={
                      health.worker.status === "ok" ? "success" : "danger"
                    }
                  >
                    {health.worker.status}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Version</dt>
                <dd className="font-mono text-xs">{health.worker.version}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Environment</dt>
                <dd>{health.worker.environment}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold mb-3">Database (D1)</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd>
                  <Badge
                    variant={
                      health.database.status === "ok" ? "success" : "danger"
                    }
                  >
                    {health.database.status}
                  </Badge>
                </dd>
              </div>
              {health.database.tableCount !== undefined && (
                <div className="flex justify-between">
                  <dt className="text-muted">Tables</dt>
                  <dd>{health.database.tableCount}</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold mb-3">Queues</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Webhooks</dt>
                <dd>
                  <Badge
                    variant={
                      health.queues.webhooks === "ok" ? "success" : "danger"
                    }
                  >
                    {health.queues.webhooks}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Analytics</dt>
                <dd>
                  <Badge
                    variant={
                      health.queues.analytics === "ok" ? "success" : "danger"
                    }
                  >
                    {health.queues.analytics}
                  </Badge>
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}
