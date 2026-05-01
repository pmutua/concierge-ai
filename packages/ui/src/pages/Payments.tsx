import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Search,
  Filter,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  AlertTriangle,
  Scale,
  HelpCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useToast } from "@/components/ui/toast";
import { api } from "@/api/client";
import { formatKES, formatDate, cn } from "@/lib/utils";
import type { Transaction } from "@/lib/types";

const statusIcons: Record<string, React.FC<{ className?: string }>> = {
  completed: CheckCircle2,
  failed: XCircle,
  pending: Loader2,
  timeout: Clock,
  cancelled: XCircle,
};

export default function Payments() {
  const tenant = useAuthStore((s) => s.tenant);
  const transactions = useTenantStore((s) => s.transactions);
  const setTransactions = useTenantStore((s) => s.setTransactions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const { toast } = useToast();

  const loadTransactions = useCallback(() => {
    if (!tenant) return;
    const params: Record<string, string> = {};
    if (statusFilter !== "all") params.status = statusFilter;
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;
    api
      .listTransactions(tenant.id, params)
      .then((r) => { setTransactions(r.items); setCursor(r.cursor ?? null); })
      .catch(() => toast("error", "Failed to load transactions"));
  }, [tenant, setTransactions, toast, statusFilter, fromDate, toDate]);

  useEffect(() => { loadTransactions(); }, [loadTransactions]);

  const loadMore = useCallback(async () => {
    if (!tenant || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const params: Record<string, string> = { cursor };
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      const r = await api.listTransactions(tenant.id, params);
      setTransactions([...(transactions ?? []), ...r.items]);
      setCursor(r.cursor ?? null);
    } catch { toast("error", "Failed to load more transactions"); }
    finally { setLoadingMore(false); }
  }, [tenant, cursor, loadingMore, transactions, setTransactions, toast, fromDate, toDate]);

  const handleExportCSV = () => {
    const header = "ID,Customer,Phone,Type,Amount,Status,M-Pesa Receipt,Date";
    const rows = filtered.map((t) =>
      [t.id, t.customerName, t.customerPhone, t.type, t.amount, t.status, t.mpesaReceipt ?? "", t.initiatedAt].join(","),
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => (transactions ?? []).filter((t) => {
    const matchSearch =
      !search ||
      t.customerName.toLowerCase().includes(search.toLowerCase()) ||
      t.customerPhone.includes(search) ||
      (t.mpesaReceipt ?? "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || t.status === statusFilter;
    return matchSearch && matchStatus;
  }), [transactions, search, statusFilter]);

  const { completedCount, failedCount, totalVolume, successRate, avgAmount } = useMemo(() => {
    const txs = transactions ?? [];
    const completed = txs.filter((t) => t.status === "completed").length;
    const failed = txs.filter((t) => t.status === "failed").length;
    const volume = txs.reduce((sum, t) => sum + t.amount, 0);
    const rate = txs.length ? Math.round((completed / txs.length) * 100) : 0;
    const avg = txs.length ? volume / txs.length : 0;
    return { completedCount: completed, failedCount: failed, totalVolume: volume, successRate: rate, avgAmount: avg };
  }, [transactions]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Payments</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {transactions.length} total transactions
          </p>
        </div>
        <Button variant="outline" onClick={handleExportCSV}>
          <Download className="h-4 w-4 mr-2" />
          Export CSV
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <Badge variant="success">{completedCount} completed</Badge>
        <Badge variant="destructive">{failedCount} failed</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Total volume</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  Sum of all M-Pesa payments received. Includes completed and pending
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-lg font-semibold text-mpesa">{formatKES(totalVolume)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Success rate</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  % of STK pushes that completed. Below 85% may indicate connectivity issues
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-lg font-semibold">{successRate}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Average payment</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  Mean transaction value. Use this to gauge your typical guest spend
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-lg font-semibold">{formatKES(avgAmount)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, phone, or M-Pesa receipt..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label="Search payments"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="timeout">Timeout</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="w-36"
          placeholder="From"
          aria-label="From date"
        />
        <Input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="w-36"
          placeholder="To"
          aria-label="To date"
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden sm:block overflow-x-auto">
            <div className="space-y-1 min-w-[720px]">
              <div className="grid grid-cols-[1fr_100px_100px_120px_80px_120px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
                <span>Customer</span>
                <span>Type</span>
                <span>Amount</span>
                <span>M-Pesa Receipt</span>
                <span>Status</span>
                <span>Date</span>
              </div>
              {filtered.map((txn) => (
                <TransactionRow key={txn.id} txn={txn} />
              ))}
              {filtered.length === 0 && (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No transactions found
                </p>
              )}
            </div>
          </div>
          {/* Mobile cards */}
          <div className="sm:hidden space-y-3">
            {filtered.map((txn) => (
              <MobileTransactionCard key={txn.id} txn={txn} />
            ))}
            {filtered.length === 0 && (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No transactions found
              </p>
            )}
          </div>
          {cursor && (
            <div className="pt-4 flex justify-center">
              <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Load More
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reconciliation Disputes */}
      <ReconciliationSection tenantId={tenant?.id} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reconciliation Disputes — Demo Scenario #11
// ---------------------------------------------------------------------------
type Dispute = {
  id: string;
  transaction_id: string;
  dispute_type: string;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
};

function ReconciliationSection({ tenantId }: { tenantId?: string }) {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const { toast } = useToast();

  const loadDisputes = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const [summary, disputeRes] = await Promise.all([
        api.getReconciliationSummary(tenantId),
        api.getReconciliationDisputes(tenantId, "open"),
      ]);
      setOpenCount(summary.openDisputes);
      setDisputes(disputeRes.disputes);
    } catch {
      /* graceful — section just shows empty */
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { loadDisputes(); }, [loadDisputes]);

  const handleResolve = async (disputeId: string, resolution: string) => {
    if (!tenantId) return;
    setResolving(disputeId);
    try {
      await api.resolveDispute(tenantId, disputeId, { resolution });
      setDisputes((prev) => prev.filter((d) => d.id !== disputeId));
      setOpenCount((c) => Math.max(0, c - 1));
      toast("success", "Dispute resolved");
    } catch {
      toast("error", "Failed to resolve dispute");
    } finally {
      setResolving(null);
    }
  };

  if (!tenantId) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Scale className="h-4 w-4" />
            Reconciliation Disputes
          </CardTitle>
          {openCount > 0 && (
            <Badge className="bg-amber-100 text-amber-700">
              <AlertTriangle className="h-3 w-3 mr-1" />
              {openCount} open
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : disputes.length === 0 ? (
          <div className="text-center py-6">
            <CheckCircle2 className="h-8 w-8 text-green-500 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">All payments reconciled — no disputes</p>
          </div>
        ) : (
          <div className="space-y-2">
            {disputes.map((d) => (
              <div key={d.id} className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/50 px-4 py-3">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{d.dispute_type.replace(/_/g, " ")}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatKES(d.amount)} • Txn: {d.transaction_id.slice(0, 8)}… • {formatDate(d.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white"
                    disabled={resolving === d.id}
                    onClick={() => handleResolve(d.id, "matched_manually")}
                  >
                    {resolving === d.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Match"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={resolving === d.id}
                    onClick={() => handleResolve(d.id, "written_off")}
                  >
                    Write Off
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TransactionRow({ txn }: { txn: Transaction }) {
  const StatusIcon = statusIcons[txn.status] ?? Clock;
  const badgeVariant =
    txn.status === "completed"
      ? "success"
      : txn.status === "failed" || txn.status === "cancelled"
        ? "destructive"
        : "warning";

  return (
    <div className="grid grid-cols-[1fr_100px_100px_120px_80px_120px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm">
      <div>
        <p className="font-medium truncate">{txn.customerName}</p>
        <p className="text-xs text-muted-foreground">{txn.customerPhone}</p>
      </div>
      <Badge variant="outline" className="text-xs uppercase w-fit">
        {txn.type}
      </Badge>
      <span className={cn("font-medium", txn.status === "completed" ? "text-mpesa" : "")}>
        {formatKES(txn.amount)}
      </span>
      <span className="text-xs text-muted-foreground font-mono">
        {txn.mpesaReceipt ?? "—"}
      </span>
      <Badge variant={badgeVariant} className="text-xs capitalize w-fit">
        <StatusIcon className="h-3 w-3 mr-1" />
        {txn.status}
      </Badge>
      <span className="text-xs text-muted-foreground">{formatDate(txn.initiatedAt)}</span>
    </div>
  );
}

function MobileTransactionCard({ txn }: { txn: Transaction }) {
  const StatusIcon = statusIcons[txn.status] ?? Clock;
  const badgeVariant =
    txn.status === "completed"
      ? "success"
      : txn.status === "failed" || txn.status === "cancelled"
        ? "destructive"
        : "warning";

  return (
    <div className="border border-border rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-sm">{txn.customerName}</p>
          <p className="text-xs text-muted-foreground">{txn.customerPhone}</p>
        </div>
        <Badge variant={badgeVariant} className="text-xs capitalize">
          <StatusIcon className="h-3 w-3 mr-1" />
          {txn.status}
        </Badge>
      </div>
      <div className="flex items-center justify-between">
        <span className={cn("text-sm font-semibold", txn.status === "completed" ? "text-mpesa" : "")}>
          {formatKES(txn.amount)}
        </span>
        <span className="text-xs text-muted-foreground">{formatDate(txn.initiatedAt)}</span>
      </div>
      {txn.mpesaReceipt && (
        <p className="text-[10px] text-muted-foreground font-mono">Receipt: {txn.mpesaReceipt}</p>
      )}
    </div>
  );
}
