import { useEffect, useState } from "react";import { useEffect, useState } from "react";






















































































































































}  );    </div>      <span className="text-xs text-muted-foreground">{formatDate(s.createdAt)}</span>      </Badge>        {s.status}      <Badge className={cn("text-xs capitalize w-fit", statusBadge(s.status as "active" | "pending" | "inactive"))}>      <span className="text-xs capitalize">{s.planTier}</span>      </Badge>        {s.kycStatus}      <Badge variant="outline" className="text-xs capitalize w-fit">      </span>        )}          "—"        ) : (          </>            <Mail className="h-3 w-3" /> {s.email}          <>        {s.email ? (      <span className="text-xs text-muted-foreground truncate flex items-center gap-1">      </div>        </p>          <Phone className="h-3 w-3" /> {s.phone}        <p className="text-xs text-muted-foreground flex items-center gap-1">        <p className="font-medium truncate">{s.name ?? "Unknown"}</p>      <div>    <div className="grid grid-cols-[1fr_160px_80px_80px_100px_100px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm">  return (function SubscriberRow({ subscriber: s }: { subscriber: Subscriber }) {}  );    </div>      </Card>        </CardContent>          </div>            )}              </p>                No subscribers found              <p className="text-sm text-muted-foreground py-8 text-center">            {filtered.length === 0 && (            ))}              <SubscriberRow key={sub.id} subscriber={sub} />            {filtered.map((sub) => (            </div>              <span>Joined</span>              <span>Status</span>              <span>Plan</span>              <span>KYC</span>              <span>Email</span>              <span>Name / Phone</span>            <div className="grid grid-cols-[1fr_160px_80px_80px_100px_100px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">            {/* Header row */}          <div className="space-y-1">        <CardContent>        </CardHeader>          </CardTitle>            {filtered.length} subscriber{filtered.length !== 1 ? "s" : ""}          <CardTitle className="text-base">        <CardHeader className="pb-3">      <Card>      {/* Subscriber list */}      </div>        </Select>          </SelectContent>            <SelectItem value="full">Full</SelectItem>            <SelectItem value="basic">Basic</SelectItem>            <SelectItem value="none">None</SelectItem>            <SelectItem value="all">All KYC</SelectItem>          <SelectContent>          </SelectTrigger>            <SelectValue placeholder="KYC Status" />            <Filter className="h-4 w-4 mr-2 text-muted-foreground" />          <SelectTrigger className="w-40">        <Select value={kycFilter} onValueChange={setKycFilter}>        </div>          />            className="pl-9"            onChange={(e) => setSearch(e.target.value)}            value={search}            placeholder="Search by name or phone..."          <Input          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />        <div className="relative flex-1 max-w-sm">      <div className="flex items-center gap-3">      {/* Filters */}      </div>        </Button>          Add Subscriber          <UserPlus className="h-4 w-4 mr-2" />        <Button>        </div>          </p>            {subscribers.length} total subscribers          <p className="text-sm text-muted-foreground mt-1">          <h2 className="text-xl font-semibold">Subscribers</h2>        <div>      <div className="flex items-center justify-between">      {/* Header */}    <div className="space-y-6">  return (  });    return matchSearch && matchKyc;    const matchKyc = kycFilter === "all" || s.kycStatus === kycFilter;      s.phone.includes(search);      (s.name ?? "").toLowerCase().includes(search.toLowerCase()) ||      !search ||    const matchSearch =  const filtered = subscribers.filter((s) => {  }, [tenant, setSubscribers]);      .catch(console.error);      .then((r) => setSubscribers(r.subscribers))      .listSubscribers(tenant.id)    api    if (!tenant) return;  useEffect(() => {  const [kycFilter, setKycFilter] = useState("all");  const [search, setSearch] = useState("");  const setSubscribers = useTenantStore((s) => s.setSubscribers);  const subscribers = useTenantStore((s) => s.subscribers);  const tenant = useAuthStore((s) => s.tenant);export default function Subscribers() { */ * Shows phone, KYC status, plan tier, and activity. * Subscribers page — list, search, filter T3 end-subscribers./**import type { Subscriber } from "@/lib/types";import { formatDate, statusBadge, cn } from "@/lib/utils";import { api } from "@/api/client";import { useTenantStore } from "@/stores/tenant";import { useAuthStore } from "@/stores/auth";} from "@/components/ui/select";  SelectValue,  SelectTrigger,  SelectItem,  SelectContent,  Select,import {import { Input } from "@/components/ui/input";import { Badge } from "@/components/ui/badge";import { Button } from "@/components/ui/button";import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";import { Search, Phone, Mail, Filter, UserPlus } from "lucide-react";import {
  Search,
  UserPlus,
  Phone,
  Mail,
  Shield,
  MoreVertical,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { cn, initials, formatDate, statusBadge } from "@/lib/utils";
import type { Subscriber } from "@/lib/types";

/**
 * Subscribers page — list, search, and manage T3 end subscribers.
 * Shows KYC status, subscription plan, activity status, and contact info.
 */
export default function Subscribers() {
  const tenant = useAuthStore((s) => s.tenant);
  const subscribers = useTenantStore((s) => s.subscribers);
  const setSubscribers = useTenantStore((s) => s.setSubscribers);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!tenant) return;
    api
      .listSubscribers(tenant.id)
      .then((r) => setSubscribers(r.subscribers))
      .catch(console.error);
  }, [tenant, setSubscribers]);

  const filtered = subscribers.filter(
    (s) =>
      (s.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search) ||
      (s.email ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Subscribers</h2>
          <p className="text-sm text-muted-foreground">
            {subscribers.length} total subscribers
          </p>
        </div>
        <Button>
          <UserPlus className="h-4 w-4 mr-2" /> Add Subscriber
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, phone, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Subscriber table/cards */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <p className="text-sm">No subscribers found</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {/* Table header */}
          <div className="hidden md:grid grid-cols-[1fr_1fr_120px_100px_100px_40px] gap-4 px-4 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">
            <span>Subscriber</span>
            <span>Contact</span>
            <span>KYC</span>
            <span>Plan</span>
            <span>Status</span>
            <span />
          </div>

          {filtered.map((sub) => (
            <SubscriberRow key={sub.id} subscriber={sub} />
          ))}
        </div>
      )}
    </div>
  );
}

function SubscriberRow({ subscriber: s }: { subscriber: Subscriber }) {
  const kycVariant =
    s.kycStatus === "full"
      ? "success"
      : s.kycStatus === "basic"
        ? "warning"
        : "secondary";

  return (
    <Card>
      <CardContent className="p-4">
        <div className="md:grid md:grid-cols-[1fr_1fr_120px_100px_100px_40px] md:gap-4 md:items-center flex flex-col gap-3">
          {/* Name + Avatar */}
          <div className="flex items-center gap-3">
            <Avatar className="h-9 w-9">
              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                {s.name ? initials(s.name) : "?"}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-medium">{s.name ?? "Unknown"}</p>
              <p className="text-xs text-muted-foreground">
                Joined {formatDate(s.createdAt)}
              </p>
            </div>
          </div>

          {/* Contact */}
          <div className="space-y-0.5">
            <p className="text-sm flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
              {s.phone}
            </p>
            {s.email && (
              <p className="text-xs flex items-center gap-1.5 text-muted-foreground">
                <Mail className="h-3 w-3" />
                {s.email}
              </p>
            )}
          </div>

          {/* KYC */}
          <Badge variant={kycVariant} className="w-fit capitalize">
            <Shield className="h-3 w-3 mr-1" />
            {s.kycStatus}
          </Badge>

          {/* Plan */}
          <span className="text-sm capitalize">{s.planTier}</span>

          {/* Status */}
          <Badge className={cn("w-fit capitalize", statusBadge(s.status as "active" | "pending" | "inactive"))}>
            {s.status}
          </Badge>

          {/* Actions */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>View Profile</DropdownMenuItem>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem className="text-error">Suspend</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardContent>
    </Card>
  );
}
