import { useEffect, useState } from "react";
import {
  Users,
  CreditCard,
  TrendingUp,
  Activity,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActivityStream } from "@/components/agents/ActivityStream";
import { AgentStatusCard } from "@/components/agents/AgentStatusCard";
import { CostAwarenessBar } from "@/components/agents/CostAwarenessBar";
import { formatKES, formatKESShort } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useAgentStore } from "@/stores/agents";
import { useCopilotActions } from "@/hooks/use-copilot-actions";
import { api } from "@/api/client";
import type { DomainAnalytics } from "@/lib/types";

/**
 * Dashboard — Agent-First hero screen (P1: Agent-First Screen-Second).
 * Layout: Activity Stream (left) | Stats + Agent Cards + Cost (right)
 */
export default function Dashboard() {
  const tenant = useAuthStore((s) => s.tenant);
  const stats = useTenantStore((s) => s.stats);
  const setStats = useTenantStore((s) => s.setStats);
  const agents = useAgentStore((s) => s.agents);
  const setAgents = useAgentStore((s) => s.setAgents);
  const activityStream = useAgentStore((s) => s.activityStream);
  const appendActivity = useAgentStore((s) => s.appendActivity);
  const { runMorningBrief, runAnalyzeCurrentPage } = useCopilotActions();
  const [copilotMetrics, setCopilotMetrics] = useState<DomainAnalytics["copilot"] | null>(null);

  useEffect(() => {
    if (!tenant) return;
    api.getDashboardStats(tenant.id).then(setStats).catch(console.error);
    api.getAgentStatuses(tenant.id).then((r) => setAgents(r.agents)).catch(console.error);
    api.getActivityStream(tenant.id).then((r) => appendActivity(r.events)).catch(console.error);
    api
      .getAnalytics(tenant.id, tenant.domainId, "30d")
      .then((data) => setCopilotMetrics(data.copilot ?? null))
      .catch(console.error);
  }, [tenant, setStats, setAgents, appendActivity]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* ====== Left Column — Activity Stream (spans 2 cols on lg) ====== */}
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Agent Activity Stream
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={runMorningBrief}>
                  <Sparkles className="h-3.5 w-3.5 mr-1" />
                  Morning Brief
                </Button>
                <Button size="sm" variant="ghost" onClick={runAnalyzeCurrentPage}>
                  Analyze
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ActivityStream events={activityStream} maxVisible={25} className="max-h-[480px]" />
          </CardContent>
        </Card>

        {/* Agent Status Cards */}
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3">Agent Health</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agents.map((agent) => (
              <AgentStatusCard key={agent.id} agent={agent} />
            ))}
            {agents.length === 0 && (
              <p className="text-sm text-muted-foreground col-span-2 py-8 text-center">
                No agents configured yet
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ====== Right Column — Stats + Cost ====== */}
      <div className="space-y-6">
        {/* Quick Stats */}
        <div className="grid grid-cols-2 gap-4">
          <StatCard
            title="Subscribers"
            value={stats?.activeSubscribers?.toLocaleString() ?? "—"}
            subtitle={stats ? `+${stats.subscriberGrowth} this month` : ""}
            icon={Users}
          />
          <StatCard
            title="Today's Payments"
            value={stats ? formatKESShort(stats.todayPaymentVolume) : "—"}
            subtitle={stats ? `${stats.todayPaymentCount} txns` : ""}
            icon={CreditCard}
          />
          <StatCard
            title="Month Volume"
            value={stats ? formatKES(stats.monthPaymentVolume) : "—"}
            subtitle=""
            icon={TrendingUp}
          />
          <StatCard
            title="Success Rate"
            value={stats ? `${stats.paymentSuccessRate}%` : "—"}
            subtitle="Payment completion"
            icon={Activity}
          />
        </div>

        {/* Cost Awareness */}
        <Card>
          <CardContent className="pt-6">
            <CostAwarenessBar
              creditUsed={stats?.creditUsed ?? 0}
              creditLimit={stats?.creditLimit ?? 1}
            />
          </CardContent>
        </Card>

        {copilotMetrics && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Copilot Funnel (30d)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Approvals</span>
                <span className="font-medium">{copilotMetrics.approvalsGranted}/{copilotMetrics.approvalsRequested}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Approval Rate</span>
                <span className="font-medium">{copilotMetrics.approvalRate}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Execution Conversion</span>
                <span className="font-medium">{copilotMetrics.conversionRate}%</span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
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
