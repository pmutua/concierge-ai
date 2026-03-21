import { useEffect, useState } from "react";
import {
  BarChart3,
  TrendingUp,
  Users,
  MessageSquare,
  Target,
  Clock,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";

/**
 * Analytics page — domain-specific metrics, charts, and trend analysis.
 * Implements P2 (Progressive Observability) via data drill-down.
 */
export default function Analytics() {
  const tenant = useAuthStore((s) => s.tenant);
  const analytics = useTenantStore((s) => s.analytics);
  const setAnalytics = useTenantStore((s) => s.setAnalytics);
  const [period, setPeriod] = useState("30d");

  useEffect(() => {
    if (!tenant) return;
    api
      .getAnalytics(tenant.id, tenant.domainId, period)
      .then(setAnalytics)
      .catch(console.error);
  }, [tenant, period, setAnalytics]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Analytics</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Domain performance metrics and trends
          </p>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="Period" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="90d">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {analytics ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <KPICard icon={TrendingUp} label="Payment Success" value={`${analytics.paymentSuccessRate}%`} />
            <KPICard icon={Clock} label="Avg Response" value={`${analytics.avgResponseTime.toFixed(1)}s`} />
            <KPICard icon={Users} label="Subscriber Growth" value={`+${analytics.subscriberGrowth}`} />
            <KPICard icon={MessageSquare} label="Conversations" value={analytics.totalConversations.toLocaleString()} />
            <KPICard icon={BarChart3} label="Avg Session Turns" value={analytics.avgSessionTurns.toFixed(1)} />
            <KPICard icon={Target} label="Intent Accuracy" value={`${analytics.intentAccuracy}%`} />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment Trend</CardTitle>
                <CardDescription>Daily payment volume</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={analytics.paymentTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="var(--color-mpesa)"
                      fill="var(--color-mpesa)"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Conversation Trend</CardTitle>
                <CardDescription>Daily agent conversations</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={analytics.conversationTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="var(--color-primary)"
                      fill="var(--color-primary)"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {analytics.copilotExecutionTrend && analytics.copilotExecutionTrend.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Copilot Execution Trend</CardTitle>
                <CardDescription>Daily successful Copilot-initiated executions</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={analytics.copilotExecutionTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="var(--color-primary)"
                      fill="var(--color-primary)"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Domain-specific metrics */}
          {Object.keys(analytics.domainSpecific).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Domain-Specific Metrics</CardTitle>
                <CardDescription className="capitalize">
                  {analytics.domainId.replace("-", " ")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {Object.entries(analytics.domainSpecific).map(([key, val]) => (
                    <div key={key} className="text-center">
                      <p className="text-2xl font-bold">{typeof val === "number" && val < 1 ? `${(val * 100).toFixed(0)}%` : val}</p>
                      <p className="text-xs text-muted-foreground capitalize mt-1">
                        {key.replace(/([A-Z])/g, " $1").trim()}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {analytics.copilot && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Copilot Conversion Metrics</CardTitle>
                <CardDescription>Approval and execution funnel for Copilot-initiated actions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.approvalsRequested}</p>
                    <p className="text-xs text-muted-foreground mt-1">Approvals Requested</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.approvalsGranted}</p>
                    <p className="text-xs text-muted-foreground mt-1">Approvals Granted</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.approvalsRejected}</p>
                    <p className="text-xs text-muted-foreground mt-1">Approvals Rejected</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.successfulExecutions}</p>
                    <p className="text-xs text-muted-foreground mt-1">Successful Executions</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.approvalRate}%</p>
                    <p className="text-xs text-muted-foreground mt-1">Approval Rate</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{analytics.copilot.conversionRate}%</p>
                    <p className="text-xs text-muted-foreground mt-1">Execution Conversion</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <BarChart3 className="h-12 w-12 mb-3 opacity-30" />
          <p className="text-sm">Loading analytics...</p>
        </div>
      )}
    </div>
  );
}

function KPICard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4 text-center">
        <Icon className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
        <p className="text-xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground mt-1">{label}</p>
      </CardContent>
    </Card>
  );
}
