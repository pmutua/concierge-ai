import { Link } from "react-router-dom";
import {
  Users,
  CreditCard,
  TrendingUp,
  MessageSquare,
  Clock,
  ArrowUpRight,
  RotateCcw,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/ui/skeleton";
import { formatKES, formatKESShort } from "@/lib/utils";
import { useTenantStore } from "@/stores/tenant";
import { useDashboardData } from "@/hooks/use-tenant-data";
import { useSSE } from "@/hooks/use-sse";
import { useCallback, useRef } from "react";

export default function Dashboard() {
  const stats = useTenantStore((s) => s.stats);
  const { loading, refetch } = useDashboardData();

  // Auto-refresh on booking/payment events via SSE
  const lastRefetch = useRef(0);
  const handleSSEEvent = useCallback(() => {
    // Debounce: at most once per 5s
    if (Date.now() - lastRefetch.current > 5000) {
      lastRefetch.current = Date.now();
      refetch();
    }
  }, [refetch]);
  useSSE({ onEvent: handleSSEEvent });

  return (
    <div className="space-y-6">
      {/* Header with refresh */}
      <div className="flex items-center justify-between">
        <div />
        <Button variant="ghost" size="sm" onClick={refetch} disabled={loading} className="text-xs text-muted-foreground">
          <RotateCcw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Setup checklist for new tenants */}
      {!loading && stats && stats.totalCustomers === 0 && stats.totalConversations === 0 && (
        <Card className="border-dashed">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Getting Started</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              { done: false, label: "Upload knowledge base documents", link: "/knowledge-base" },
              { done: false, label: "Connect a messaging channel", link: "/channels" },
              { done: false, label: "Send your first test message", link: "/conversations" },
            ].map((step) => (
              <Link key={step.label} to={step.link} className="flex items-center gap-2 text-sm hover:underline">
                {step.done
                  ? <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                  : <Circle className="h-4 w-4 text-muted-foreground shrink-0" />}
                <span className={step.done ? "line-through text-muted-foreground" : ""}>{step.label}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Customers"
              value={stats?.totalCustomers?.toLocaleString() ?? "0"}
              subtitle={stats ? `+${stats.customerGrowth} this month` : ""}
              icon={Users}
            />
            <StatCard
              title="Conversations"
              value={stats?.totalConversations?.toLocaleString() ?? "0"}
              subtitle={stats ? `${stats.autoHandledPct}% resolved by AI` : ""}
              icon={MessageSquare}
            />
            <StatCard
              title="Today's Payments"
              value={stats ? formatKESShort(stats.todayPaymentVolume) : "0"}
              subtitle={stats ? `${stats.todayPaymentCount} transactions` : ""}
              icon={CreditCard}
            />
            <StatCard
              title="Month Volume"
              value={stats ? formatKES(stats.monthPaymentVolume) : "KES 0"}
              subtitle={stats ? `${stats.paymentSuccessRate}% success rate` : ""}
              icon={TrendingUp}
            />
          </>
        )}
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">AI Response Speed</span>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-xl font-bold">
              {stats?.avgResponseTime != null ? `${(stats.avgResponseTime / 1000).toFixed(1)}s` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Chat → Payment Rate</span>
              <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-xl font-bold">
              {stats?.conversionRate != null ? `${stats.conversionRate}%` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Escalated</span>
              <Users className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-xl font-bold">
              {stats?.escalatedCount?.toLocaleString() ?? "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Conversations needing your attention</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick links */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link to="/conversations" className="text-sm text-primary hover:underline flex items-center gap-1">
            <MessageSquare className="h-3.5 w-3.5" /> View conversations
          </Link>
          <Link to="/knowledge-base" className="text-sm text-primary hover:underline flex items-center gap-1">
            <ArrowUpRight className="h-3.5 w-3.5" /> Manage knowledge base
          </Link>
          <Link to="/payments" className="text-sm text-primary hover:underline flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5" /> Payment history
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground">{title}</span>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <p className="text-xl font-bold">{value}</p>
        {subtitle && (
          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        )}
      </CardContent>
    </Card>
  );
}
