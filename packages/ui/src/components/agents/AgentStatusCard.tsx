import { Activity, Clock, MessageSquare, Target, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn, timeAgo } from "@/lib/utils";
import type { AgentStatus } from "@/lib/types";

interface AgentStatusCardProps {
  agent: AgentStatus;
  className?: string;
}

/**
 * Agent Status Card — shows health, uptime, accuracy, and last activity.
 * Implements P2 (Progressive Observability) and P3 (Trust Through Transparency).
 * Green/yellow/red status with key metrics visible at a glance.
 */
export function AgentStatusCard({ agent, className }: AgentStatusCardProps) {
  const statusVariant =
    agent.status === "healthy"
      ? "success"
      : agent.status === "degraded"
        ? "warning"
        : "destructive";

  return (
    <Card className={cn("hover:shadow-md transition-shadow", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{agent.name}</CardTitle>
          <Badge variant={statusVariant} className="capitalize">
            {agent.status}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground capitalize">
          {agent.domainId.replace("-", " ")}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Uptime bar */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Activity className="h-3 w-3" /> Uptime
            </span>
            <span className="text-xs font-medium">{agent.uptime}%</span>
          </div>
          <Progress value={agent.uptime} className="h-2" />
        </div>

        {/* Quick stats grid */}
        <div className="grid grid-cols-2 gap-3">
          <Metric
            icon={MessageSquare}
            label="Messages"
            value={agent.messagesMonth.toLocaleString()}
          />
          <Metric
            icon={Clock}
            label="Avg Response"
            value={`${agent.avgResponseTime.toFixed(1)}s`}
          />
          <Metric
            icon={Target}
            label="Accuracy"
            value={`${agent.accuracy}%`}
          />
          <Metric
            icon={TrendingUp}
            label="Total"
            value={agent.messagesTotal.toLocaleString()}
          />
        </div>

        {/* Last activity */}
        <p className="text-xs text-muted-foreground text-right">
          Last activity: {timeAgo(agent.lastActivity)}
        </p>
      </CardContent>
    </Card>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}
