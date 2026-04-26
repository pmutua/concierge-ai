"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Tenant } from "@/lib/types";
import { Card, Badge } from "@/components/ui";
import { formatDate, cn } from "@/lib/utils";
import { Search, Building2, MoreVertical } from "lucide-react";

export default function TenantsPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  useEffect(() => {
    api
      .listTenants()
      .then((r) => setTenants(r.tenants))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.admin_email.toLowerCase().includes(search.toLowerCase()) ||
      t.domain_id.toLowerCase().includes(search.toLowerCase())
  );

  const handleSuspend = async (id: string) => {
    try {
      await api.suspendTenant(id);
      setTenants((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: "suspended" } : t))
      );
    } catch (e) {
      alert(`Failed: ${e instanceof Error ? e.message : e}`);
    }
    setActionId(null);
  };

  const handleActivate = async (id: string) => {
    try {
      await api.activateTenant(id);
      setTenants((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: "active" } : t))
      );
    } catch (e) {
      alert(`Failed: ${e instanceof Error ? e.message : e}`);
    }
    setActionId(null);
  };

  if (loading) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Tenants</h1>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-16 rounded-xl border border-border bg-white animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-6">Tenants</h1>
        <Card className="text-danger">{error}</Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">
          Tenants{" "}
          <span className="text-muted font-normal text-base">
            ({tenants.length})
          </span>
        </h1>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
        <input
          type="text"
          placeholder="Search by name, email, or domain..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-border bg-white pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
        />
      </div>

      <Card className="p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface">
              <th className="text-left p-3 font-medium text-muted">Tenant</th>
              <th className="text-left p-3 font-medium text-muted">Domain</th>
              <th className="text-left p-3 font-medium text-muted">Plan</th>
              <th className="text-left p-3 font-medium text-muted">Status</th>
              <th className="text-left p-3 font-medium text-muted">Created</th>
              <th className="w-10 p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((tenant) => (
              <tr key={tenant.id} className="hover:bg-surface/50">
                <td className="p-3">
                  <Link
                    href={`/tenants/${tenant.id}`}
                    className="hover:text-accent"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-medium">{tenant.name}</div>
                        <div className="text-xs text-muted">
                          {tenant.admin_email}
                        </div>
                      </div>
                    </div>
                  </Link>
                </td>
                <td className="p-3">
                  <span className="capitalize">
                    {tenant.domain_id.replace("_", " ")}
                  </span>
                </td>
                <td className="p-3">
                  <Badge>{tenant.plan}</Badge>
                </td>
                <td className="p-3">
                  <Badge
                    variant={
                      tenant.status === "active"
                        ? "success"
                        : tenant.status === "suspended"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {tenant.status}
                  </Badge>
                </td>
                <td className="p-3 text-muted">
                  {formatDate(tenant.created_at)}
                </td>
                <td className="p-3 relative">
                  <button
                    onClick={() =>
                      setActionId(actionId === tenant.id ? null : tenant.id)
                    }
                    className="p-1 rounded hover:bg-surface"
                  >
                    <MoreVertical className="h-4 w-4 text-muted" />
                  </button>
                  {actionId === tenant.id && (
                    <div className="absolute right-3 top-10 z-10 w-40 rounded-lg border border-border bg-white shadow-lg py-1">
                      <Link
                        href={`/tenants/${tenant.id}`}
                        className="block px-3 py-1.5 text-sm hover:bg-surface"
                      >
                        View Details
                      </Link>
                      {tenant.status === "active" ? (
                        <button
                          onClick={() => handleSuspend(tenant.id)}
                          className="block w-full text-left px-3 py-1.5 text-sm text-danger hover:bg-surface"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          onClick={() => handleActivate(tenant.id)}
                          className="block w-full text-left px-3 py-1.5 text-sm text-success hover:bg-surface"
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted">
                  No tenants match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
