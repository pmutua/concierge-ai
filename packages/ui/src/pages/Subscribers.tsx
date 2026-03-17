import { useEffect, useState } from "react";
import { Search, Phone, Mail, Filter, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { formatDate, statusBadge, cn } from "@/lib/utils";
import type { Subscriber } from "@/lib/types";

/**
 * Subscribers page — list, search, filter T3 end-subscribers.
 * Shows phone, KYC status, plan tier, and activity.
 */
export default function Subscribers() {
  const tenant = useAuthStore((s) => s.tenant);
  const subscribers = useTenantStore((s) => s.subscribers);
  const setSubscribers = useTenantStore((s) => s.setSubscribers);
  const [search, setSearch] = useState("");
  const [kycFilter, setKycFilter] = useState("all");

  useEffect(() => {
    if (!tenant) return;
    api
      .listSubscribers(tenant.id)
      .then((r) => setSubscribers(r.subscribers))
      .catch(console.error);
  }, [tenant, setSubscribers]);

  const filtered = subscribers.filter((s) => {
    const matchSearch =
      !search ||
      (s.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search);
    const matchKyc = kycFilter === "all" || s.kycStatus === kycFilter;
    return matchSearch && matchKyc;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Subscribers</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {subscribers.length} total subscribers
          </p>
        </div>
        <Button>
          <UserPlus className="h-4 w-4 mr-2" />
          Add Subscriber
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={kycFilter} onValueChange={setKycFilter}>
          <SelectTrigger className="w-40">
            <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
            <SelectValue placeholder="KYC Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All KYC</SelectItem>
            <SelectItem value="none">None</SelectItem>
            <SelectItem value="basic">Basic</SelectItem>
            <SelectItem value="full">Full</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Subscriber list */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {filtered.length} subscriber{filtered.length !== 1 ? "s" : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1">
            {/* Header row */}
            <div className="grid grid-cols-[1fr_160px_80px_80px_100px_100px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
              <span>Name / Phone</span>
              <span>Email</span>
              <span>KYC</span>
              <span>Plan</span>
              <span>Status</span>
              <span>Joined</span>
            </div>
            {filtered.map((sub) => (
              <SubscriberRow key={sub.id} subscriber={sub} />
            ))}
            {filtered.length === 0 && (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No subscribers found
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SubscriberRow({ subscriber: s }: { subscriber: Subscriber }) {
  return (
    <div className="grid grid-cols-[1fr_160px_80px_80px_100px_100px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm">
      <div>
        <p className="font-medium truncate">{s.name ?? "Unknown"}</p>
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <Phone className="h-3 w-3" /> {s.phone}
        </p>
      </div>
      <span className="text-xs text-muted-foreground truncate flex items-center gap-1">
        {s.email ? (
          <>
            <Mail className="h-3 w-3" /> {s.email}
          </>
        ) : (
          "—"
        )}
      </span>
      <Badge variant="outline" className="text-xs capitalize w-fit">
        {s.kycStatus}
      </Badge>
      <span className="text-xs capitalize">{s.planTier}</span>
      <Badge className={cn("text-xs capitalize w-fit", statusBadge(s.status as "active" | "pending" | "inactive"))}>
        {s.status}
      </Badge>
      <span className="text-xs text-muted-foreground">{formatDate(s.createdAt)}</span>
    </div>
  );
}
