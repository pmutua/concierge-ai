"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Tenant } from "@/lib/types";
import { Card, Badge, StatCard } from "@/components/ui";
import { formatDate, formatCurrency } from "@/lib/utils";
import { ArrowLeft, ExternalLink } from "lucide-react";

export default function TenantDetailPage() {
  const params = useParams();
  const router = useRouter();
  const tenantId = params.id as string;

  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [dashboard, setDashboard] = useState<Record<string, unknown> | null>(null);
  const [channels, setChannels] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.getTenant(tenantId),
      api.getTenantDashboard(tenantId).catch(() => null),
      api.getTenantChannels(tenantId).catch(() => ({ channels: [] })),
    ])
      .then(([t, d, ch]) => {
        setTenant(t.tenant);
        setDashboard(d);
        setChannels(ch?.channels ?? []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [tenantId]);

  if (loading) {
    return (
      <div>
        <div className="h-8 w-48 bg-white animate-pulse rounded mb-6" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white animate-pulse rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !tenant) {
    return (
      <Card className="text-danger">{error || "Tenant not found"}</Card>
    );
  }

  const stats = dashboard as Record<string, number | undefined> | null;

  return (
    <div>
      <button
        onClick={() => router.push("/tenants")}
        className="flex items-center gap-1 text-sm text-muted hover:text-primary mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Tenants
      </button>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold">{tenant.name}</h1>
          <div className="text-sm text-muted">
            {tenant.admin_email} · {tenant.domain_id.replace("_", " ")} ·
            Created {formatDate(tenant.created_at)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{tenant.plan}</Badge>
          <Badge
            variant={tenant.status === "active" ? "success" : "danger"}
          >
            {tenant.status}
          </Badge>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard
            label="Customers"
            value={stats.totalCustomers ?? 0}
            accent="accent"
          />
          <StatCard
            label="Conversations"
            value={stats.totalConversations ?? 0}
            accent="accent"
          />
          <StatCard
            label="Revenue"
            value={formatCurrency(Number(stats.totalRevenue ?? 0))}
            accent="success"
          />
          <StatCard
            label="AI Resolution"
            value={`${stats.aiResolutionRate ?? 0}%`}
            accent="success"
          />
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-sm font-semibold mb-3">Channels</h2>
          {channels.length === 0 ? (
            <div className="text-sm text-muted">No channels configured</div>
          ) : (
            <div className="space-y-2">
              {channels.map((ch: any) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="capitalize">{ch.channel_type}</span>
                    <Badge
                      variant={
                        ch.status === "active" ? "success" : "warning"
                      }
                    >
                      {ch.status}
                    </Badge>
                  </div>
                  <span className="text-muted text-xs">{ch.identifier}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-sm font-semibold mb-3">Tenant Info</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">ID</dt>
              <dd className="font-mono text-xs">{tenant.id}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Domain</dt>
              <dd className="capitalize">
                {tenant.domain_id.replace("_", " ")}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Plan</dt>
              <dd className="capitalize">{tenant.plan}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Admin</dt>
              <dd>{tenant.admin_email}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">T2 Dashboard</dt>
              <dd>
                <a
                  href={`http://localhost:3000/dashboard`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent inline-flex items-center gap-1"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
