"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { PlatformStats } from "@/lib/types";
import { StatCard, Card } from "@/components/ui";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPlatformStats()
      .then((r) => setStats(r.stats))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Platform Dashboard</h1>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-border bg-white animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Platform Dashboard</h1>
        <Card className="text-danger">{error || "Failed to load stats"}</Card>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Platform Dashboard</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Total Tenants"
          value={stats.totalTenants}
          sub={`${stats.activeTenants} active`}
          accent="accent"
        />
        <StatCard
          label="Subscribers"
          value={stats.totalSubscribers.toLocaleString()}
          accent="success"
        />
        <StatCard
          label="Conversations"
          value={stats.totalConversations.toLocaleString()}
          accent="accent"
        />
        <StatCard
          label="Messages"
          value={stats.totalMessages.toLocaleString()}
          accent="accent"
        />
        <StatCard
          label="Platform Revenue"
          value={formatCurrency(stats.totalRevenue)}
          accent="success"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-sm font-semibold mb-3">Tenants by Plan</h2>
          <div className="space-y-2">
            {Object.entries(stats.tenantsByPlan).map(([plan, count]) => (
              <div key={plan} className="flex items-center justify-between">
                <span className="text-sm capitalize">{plan}</span>
                <span className="text-sm font-medium">{count}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold mb-3">Tenants by Domain</h2>
          <div className="space-y-2">
            {Object.entries(stats.tenantsByDomain).map(([domain, count]) => (
              <div key={domain} className="flex items-center justify-between">
                <span className="text-sm capitalize">
                  {domain.replace("_", " ")}
                </span>
                <span className="text-sm font-medium">{count}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {stats.recentSignups.length > 0 && (
        <Card className="mt-6">
          <h2 className="text-sm font-semibold mb-3">Recent Signups</h2>
          <div className="divide-y divide-border">
            {stats.recentSignups.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between py-2"
              >
                <div>
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="text-xs text-muted">
                    {t.domain_id} · {t.admin_email}
                  </div>
                </div>
                <div className="text-xs text-muted">
                  {formatDate(t.created_at)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
