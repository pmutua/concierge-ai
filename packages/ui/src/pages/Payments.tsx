import { useEffect, useState } from "react";
import {
  Search,
  Filter,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  RotateCcw,
} from "lucide-react";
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
import { useCopilotActions } from "@/hooks/use-copilot-actions";
import { api } from "@/api/client";
import { formatKES, formatDate, cn } from "@/lib/utils";
import type { Transaction } from "@/lib/types";

const statusIcons: Record<string, React.FC<{ className?: string }>> = {
  completed: CheckCircle2,
  failed: XCircle,
  pending: Loader2,
  initiated: Clock,
  cancelled: XCircle,
};

/**
 * Payments page — transaction listing with filters, M-Pesa refs, timeline details.
 * P3 (Trust Through Transparency): every payment has a visible audit trail.
 */
export default function Payments() {
  const tenant = useAuthStore((s) => s.tenant);
  const transactions = useTenantStore((s) => s.transactions);
  const setTransactions = useTenantStore((s) => s.setTransactions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const { runRetryPayments } = useCopilotActions();

  useEffect(() => {
    if (!tenant) return;
    api
      .listTransactions(tenant.id)
      .then((r) => setTransactions(r.transactions))
      .catch(console.error);
  }, [tenant, setTransactions]);

  const filtered = transactions.filter((t) => {
    const matchSearch =
      !search ||
      t.subscriberName.toLowerCase().includes(search.toLowerCase()) ||
      t.subscriberPhone.includes(search) ||
      (t.mpesaRef ?? "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || t.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const completedCount = transactions.filter((t) => t.status === "completed").length;
  const failedCount = transactions.filter((t) => t.status === "failed").length;
  const totalVolume = transactions.reduce((sum, t) => sum + t.amount, 0);
  const successRate = transactions.length
    ? Math.round((completedCount / transactions.length) * 100)
    : 0;
  const avgAmount = transactions.length ? totalVolume / transactions.length : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Payments</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {transactions.length} total transactions
          </p>
        </div>
        <div className="flex items-center gap-2">
          {failedCount > 0 && (
            <Button variant="outline" onClick={runRetryPayments}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Retry Failed
            </Button>
          )}
          <Button variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Summary badges */}
      <div className="flex items-center gap-3">
        <Badge variant="success">{completedCount} completed</Badge>
        <Badge variant="destructive">{failedCount} failed</Badge>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Total volume</p>
            <p className="text-lg font-semibold text-mpesa">
              {formatKES(totalVolume)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Success rate</p>
            <p className="text-lg font-semibold">{successRate}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Average payment</p>
            <p className="text-lg font-semibold">{formatKES(avgAmount)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, phone, or M-Pesa ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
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
            <SelectItem value="initiated">Initiated</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Transaction list */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Transactions</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div className="space-y-1 min-w-[720px]">
            <div className="grid grid-cols-[1fr_100px_100px_100px_80px_120px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
              <span>Subscriber</span>
              <span>Type</span>
              <span>Amount</span>
              <span>M-Pesa Ref</span>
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
        </CardContent>
      </Card>
    </div>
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
    <div className="grid grid-cols-[1fr_100px_100px_100px_80px_120px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm">
      <div>
        <p className="font-medium truncate">{txn.subscriberName}</p>
        <p className="text-xs text-muted-foreground">{txn.subscriberPhone}</p>
      </div>
      <Badge variant="outline" className="text-xs uppercase w-fit">
        {txn.type}
      </Badge>
      <span className={cn("font-medium", txn.status === "completed" ? "text-mpesa" : "")}>
        {formatKES(txn.amount)}
      </span>
      <span className="text-xs text-muted-foreground font-mono">
        {txn.mpesaRef ?? "—"}
      </span>
      <Badge variant={badgeVariant} className="text-xs capitalize w-fit">
        <StatusIcon className="h-3 w-3 mr-1" />
        {txn.status}
      </Badge>
      <span className="text-xs text-muted-foreground">{formatDate(txn.createdAt)}</span>
    </div>
  );
}
