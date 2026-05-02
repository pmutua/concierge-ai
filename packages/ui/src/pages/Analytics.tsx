import { useEffect, useState } from "react";
import {
  BarChart3,
  TrendingUp,
  Users,
  MessageSquare,
  Target,
  Clock,
  CheckCircle2,
  HelpCircle,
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
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { formatKES } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

export default function Analytics() {
  const tenant = useAuthStore((s) => s.tenant);
  const analytics = useTenantStore((s) => s.analytics);
  const setAnalytics = useTenantStore((s) => s.setAnalytics);
  const [period, setPeriod] = useState("30d");
  const { toast } = useToast();

  useEffect(() => {
    if (!tenant) return;
    api.getAnalytics(tenant.id, period)
      .then(setAnalytics)
      .catch(() => toast("error", "Failed to load analytics"));
  }, [tenant, period, setAnalytics, toast]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Analytics</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Business performance metrics and trends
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
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-4">
            <KPICard icon={TrendingUp} label="Payment Success" value={`${analytics.paymentSuccessRate ?? 0}%`} tip="Percentage of M-Pesa STK pushes completed successfully" />
            <KPICard icon={Clock} label="Avg Response" value={analytics.avgResponseTime != null ? `${(analytics.avgResponseTime / 1000).toFixed(1)}s` : "—"} tip="How fast AI replies to guests. Under 3s is excellent" />
            <KPICard icon={CheckCircle2} label="Auto-Resolved" value={analytics.autoResolutionRate != null ? `${analytics.autoResolutionRate}%` : "—"} tip="Conversations fully handled by AI without human help" />
            <KPICard icon={Users} label="Customer Growth" value={`+${analytics.customerGrowth ?? 0}`} tip="New unique customers this period" />
            <KPICard icon={MessageSquare} label="Conversations" value={(analytics.totalConversations ?? 0).toLocaleString()} tip="Total chat threads across all channels" />
            <KPICard icon={Target} label="Conversion Rate" value={`${analytics.conversionRate ?? 0}%`} tip="% of conversations that lead to a booking or payment" />
            <KPICard icon={BarChart3} label="Revenue Influenced" value={formatKES(analytics.revenueInfluenced ?? 0)} tip="Total revenue from AI-assisted bookings" />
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
                    <RechartsTooltip />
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
                <CardDescription>Daily conversations</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={analytics.conversationTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                    <RechartsTooltip />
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

          {/* Top Questions */}
          {(analytics.topQuestions?.length ?? 0) > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top Customer Intents</CardTitle>
                <CardDescription>Most frequent conversation topics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {analytics.topQuestions.map((q, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground truncate flex-1">{q.intent}</span>
                      <span className="font-medium ml-4">{q.count}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <div className="space-y-4 w-full max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
              ))}
            </div>
            <div className="h-64 rounded-lg bg-muted animate-pulse" />
            <div className="h-40 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
      )}
    </div>
  );
}

function KPICard({
  icon: Icon,
  label,
  value,
  tip,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  value: string;
  tip?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4 text-center">
        <div className="flex items-center justify-center gap-1 mb-2">
          <Icon className="h-5 w-5 text-muted-foreground" />
          {tip && (
            <Tooltip>
              <TooltipTrigger asChild>
                <HelpCircle className="h-3 w-3 text-muted-foreground/40 cursor-help" />
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-[200px]">
                {tip}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <p className="text-xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground mt-1">{label}</p>
      </CardContent>
    </Card>
  );
}
