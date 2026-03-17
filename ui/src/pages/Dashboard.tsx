import { useEffect } from "react";import { useEffect } from "react";











































































































































}  );    </Card>      </CardContent>        )}          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>        {subtitle && (        <p className="text-xl font-bold">{value}</p>        </div>          <Icon className="h-4 w-4 text-muted-foreground" />          <span className="text-xs text-muted-foreground">{title}</span>        <div className="flex items-center justify-between mb-2">      <CardContent className="pt-5 pb-4">    <Card>  return (}) {  icon: React.FC<{ className?: string }>;  subtitle: string;  value: string;  title: string;}: {  icon: Icon,  subtitle,  value,  title,function StatCard({}  );    </div>      </div>        </Card>          </CardContent>            />              creditLimit={stats?.creditLimit ?? 1}              creditUsed={stats?.creditUsed ?? 0}            <CostAwarenessBar          <CardContent className="pt-6">        <Card>        {/* Cost Awareness */}        </div>          />            icon={Activity}            subtitle="Payment completion"            value={stats ? `${stats.paymentSuccessRate}%` : "—"}            title="Success Rate"          <StatCard          />            icon={TrendingUp}            subtitle=""            value={stats ? formatKES(stats.monthPaymentVolume) : "—"}            title="Month Volume"          <StatCard          />            icon={CreditCard}            subtitle={stats ? `${stats.todayPaymentCount} txns` : ""}            value={stats ? formatKESShort(stats.todayPaymentVolume) : "—"}            title="Today's Payments"          <StatCard          />            icon={Users}            subtitle={stats ? `+${stats.subscriberGrowth} this month` : ""}            value={stats?.activeSubscribers?.toLocaleString() ?? "—"}            title="Subscribers"          <StatCard        <div className="grid grid-cols-2 gap-4">        {/* Quick Stats */}      <div className="space-y-6">      {/* ====== Right Column — Stats + Cost ====== */}      </div>        </div>          </div>            )}              </p>                No agents configured yet              <p className="text-sm text-muted-foreground col-span-2 py-8 text-center">            {agents.length === 0 && (            ))}              <AgentStatusCard key={agent.id} agent={agent} />            {agents.map((agent) => (          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">          <h3 className="text-sm font-medium text-muted-foreground mb-3">Agent Health</h3>        <div>        {/* Agent Status Cards */}        </Card>          </CardContent>            <ActivityStream events={activityStream} maxVisible={25} className="max-h-[480px]" />          <CardContent>          </CardHeader>            </CardTitle>              Agent Activity Stream              <Activity className="h-4 w-4 text-primary" />            <CardTitle className="text-base flex items-center gap-2">          <CardHeader className="pb-3">        <Card>      <div className="lg:col-span-2 space-y-6">      {/* ====== Left Column — Activity Stream (spans 2 cols on lg) ====== */}    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">  return (  }, [tenant, setStats, setAgents, appendActivity]);    api.getActivityStream(tenant.id).then((r) => appendActivity(r.events)).catch(console.error);    api.getAgentStatuses(tenant.id).then((r) => setAgents(r.agents)).catch(console.error);    api.getDashboardStats(tenant.id).then(setStats).catch(console.error);    if (!tenant) return;  useEffect(() => {  const appendActivity = useAgentStore((s) => s.appendActivity);  const activityStream = useAgentStore((s) => s.activityStream);  const setAgents = useAgentStore((s) => s.setAgents);  const agents = useAgentStore((s) => s.agents);  const setStats = useTenantStore((s) => s.setStats);  const stats = useTenantStore((s) => s.stats);  const tenant = useAuthStore((s) => s.tenant);export default function Dashboard() { */ * Layout: Activity Stream (left) | Stats + Agent Cards + Cost (right) * Dashboard — Agent-First hero screen (P1: Agent-First Screen-Second)./**import { api } from "@/api/client";import { useAgentStore } from "@/stores/agents";import { useTenantStore } from "@/stores/tenant";import { useAuthStore } from "@/stores/auth";import { formatKES, formatKESShort } from "@/lib/utils";import { CostAwarenessBar } from "@/components/agents/CostAwarenessBar";import { AgentStatusCard } from "@/components/agents/AgentStatusCard";import { ActivityStream } from "@/components/agents/ActivityStream";import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";} from "lucide-react";  Activity,  TrendingUp,  CreditCard,  Users,import {import {
  Users,
  CreditCard,
  TrendingUp,
  Coins,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { ActivityStream } from "@/components/agents/ActivityStream";
import { AgentStatusCard } from "@/components/agents/AgentStatusCard";
import { CostAwarenessBar } from "@/components/agents/CostAwarenessBar";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useAgentStore } from "@/stores/agents";
import { api } from "@/api/client";
import { cn, formatKES, formatKESShort } from "@/lib/utils";

/**
 * Dashboard — the hero screen.
 * Implements P1 (Agent-First, Screen-Second): Activity stream takes center stage.
 * Quick stats, agent health, and cost awareness at a glance.
 */
export default function Dashboard() {
  const tenant = useAuthStore((s) => s.tenant);
  const stats = useTenantStore((s) => s.stats);
  const setStats = useTenantStore((s) => s.setStats);
  const agents = useAgentStore((s) => s.agents);
  const setAgents = useAgentStore((s) => s.setAgents);
  const activityStream = useAgentStore((s) => s.activityStream);
  const appendActivity = useAgentStore((s) => s.appendActivity);

  useEffect(() => {
    if (!tenant) return;
    api.getDashboardStats(tenant.id).then(setStats).catch(console.error);
    api.getAgentStatuses(tenant.id).then((r) => setAgents(r.agents)).catch(console.error);
    api.getActivityStream(tenant.id).then((r) => appendActivity(r.events)).catch(console.error);
  }, [tenant, setStats, setAgents, appendActivity]);

  return (
    <div className="space-y-6">
      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Active Subscribers"
          value={stats?.activeSubscribers.toLocaleString() ?? "—"}
          change={stats?.subscriberGrowth}
          icon={Users}
        />
        <StatCard
          title="Today's Payments"
          value={stats ? formatKESShort(stats.todayPaymentVolume) : "—"}
          subtitle={stats ? `${stats.todayPaymentCount} transactions` : undefined}
          icon={CreditCard}
        />
        <StatCard
          title="Payment Success"
          value={stats ? `${stats.paymentSuccessRate}%` : "—"}
          icon={TrendingUp}
        />
        <StatCard
          title="Monthly Revenue"
          value={stats ? formatKES(stats.monthPaymentVolume) : "—"}
          icon={Coins}
        />
      </div>

      {/* Main content — 2-column layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Activity Stream — takes 2/3 width (hero) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Agent Activity</CardTitle>
            <CardDescription>
              Real-time feed of agent actions, payments, and subscriber events
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityStream events={activityStream} maxVisible={15} className="max-h-[480px]" />
          </CardContent>
        </Card>

        {/* Right column — Cost + Agent Status */}
        <div className="space-y-6">
          {/* Cost Awareness */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Credit Usage</CardTitle>
            </CardHeader>
            <CardContent>
              <CostAwarenessBar
                creditUsed={stats?.creditUsed ?? 0}
                creditLimit={stats?.creditLimit ?? 1}
              />
            </CardContent>
          </Card>

          {/* Agent Health */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Agent Health</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {agents.length > 0 ? (
                agents.slice(0, 3).map((a) => (
                  <AgentStatusCard key={a.id} agent={a} />
                ))
              ) : (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No agents configured yet
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stat Card
// ---------------------------------------------------------------------------

function StatCard({
  title,
  value,
  change,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  change?: number;
  subtitle?: string;
  icon: React.FC<{ className?: string }>;
}) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="mt-2">
          <p className="text-2xl font-bold">{value}</p>
          {change != null && (
            <p
              className={cn(
                "text-xs flex items-center gap-0.5 mt-1",
                change >= 0 ? "text-success" : "text-error",
              )}
            >
              {change >= 0 ? (
                <ArrowUpRight className="h-3 w-3" />
              ) : (
                <ArrowDownRight className="h-3 w-3" />
              )}
              {Math.abs(change)} this month
            </p>
          )}
          {subtitle && (
            <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
