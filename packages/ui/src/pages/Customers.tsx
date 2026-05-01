import { useEffect, useState, useCallback } from "react";
import { Search, Phone, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { formatDate, formatKES } from "@/lib/utils";
import type { Customer } from "@/lib/types";

export default function Customers() {
  const tenant = useAuthStore((s) => s.tenant);
  const customers = useTenantStore((s) => s.customers);
  const setCustomers = useTenantStore((s) => s.setCustomers);
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    api.listCustomers(tenant.id, { limit: 50 })
      .then((r) => { setCustomers(r.items); setCursor(r.cursor ?? null); })
      .catch(() => toast("error", "Failed to load customers"))
      .finally(() => setLoading(false));
  }, [tenant, setCustomers, toast]);

  const loadMore = useCallback(async () => {
    if (!tenant || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await api.listCustomers(tenant.id, { cursor, limit: 50 });
      setCustomers([...customers, ...r.items]);
      setCursor(r.cursor ?? null);
    } catch { toast("error", "Failed to load more customers"); }
    finally { setLoadingMore(false); }
  }, [tenant, cursor, loadingMore, customers, setCustomers, toast]);

  const filtered = (customers ?? []).filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (c.name ?? "").toLowerCase().includes(q) ||
      c.phone.includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Customers</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {customers.length} total customers
        </p>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
          aria-label="Search customers"
        />
      </div>

      {/* Customer list */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {filtered.length} customer{filtered.length !== 1 ? "s" : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ListSkeleton rows={5} />
          ) : (
            <>
              {/* Desktop */}
              <div className="hidden sm:block space-y-1">
                <div className="grid grid-cols-[1fr_100px_80px_100px_100px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
                  <span>Name / Phone</span>
                  <span>Channel</span>
                  <span>Chats</span>
                  <span>Total Paid</span>
                  <span>Since</span>
                </div>
                {filtered.map((c) => (
                  <CustomerRow key={c.id} customer={c} />
                ))}
              </div>
              {/* Mobile */}
              <div className="sm:hidden space-y-3">
                {filtered.map((c) => (
                  <MobileCustomerCard key={c.id} customer={c} />
                ))}
              </div>
              {filtered.length === 0 && (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No customers found
                </p>
              )}
              {cursor && !search && (
                <div className="pt-4 flex justify-center">
                  <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Load More
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CustomerRow({ customer: c }: { customer: Customer }) {
  return (
    <div className="grid grid-cols-[1fr_100px_80px_100px_100px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm">
      <div>
        <p className="font-medium truncate">{c.name ?? "Unknown"}</p>
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <Phone className="h-3 w-3" /> {c.phone}
        </p>
      </div>
      <Badge variant="outline" className="text-xs capitalize w-fit">
        {c.channel}
      </Badge>
      <span className="text-xs">{c.conversationCount}</span>
      <span className="text-xs font-medium">{formatKES(c.totalPaid)}</span>
      <span className="text-xs text-muted-foreground">{formatDate(c.createdAt)}</span>
    </div>
  );
}

function MobileCustomerCard({ customer: c }: { customer: Customer }) {
  return (
    <div className="border border-border rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-sm">{c.name ?? "Unknown"}</p>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Phone className="h-3 w-3" /> {c.phone}
          </p>
        </div>
        <Badge variant="outline" className="text-xs capitalize">
          {c.channel}
        </Badge>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{c.conversationCount} chat{c.conversationCount !== 1 ? "s" : ""}</span>
        <span className="font-medium text-foreground">{formatKES(c.totalPaid)}</span>
        <span>Since {formatDate(c.createdAt)}</span>
      </div>
    </div>
  );
}
