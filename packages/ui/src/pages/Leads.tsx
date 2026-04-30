import { useEffect, useState } from "react";
import {
  Target,
  Phone,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/components/ui/toast";
import { api } from "@/api/client";
import { cn, timeAgo } from "@/lib/utils";
import type { LeadPipeline, Lead, LeadStage } from "@/lib/types";

const STAGE_CONFIG: Record<LeadStage, { label: string; color: string; icon: React.FC<{ className?: string }> }> = {
  new: { label: "New", color: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300", icon: Users },
  qualified: { label: "Qualified", color: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300", icon: Target },
  contacted: { label: "Contacted", color: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300", icon: Phone },
  converted: { label: "Converted", color: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300", icon: UserCheck },
  lost: { label: "Lost", color: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300", icon: UserX },
};

const PIPELINE_ORDER: LeadStage[] = ["new", "qualified", "contacted", "converted", "lost"];

export default function Leads() {
  const tenant = useAuthStore((s) => s.tenant);
  const { toast } = useToast();
  const [pipeline, setPipeline] = useState<LeadPipeline | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPipeline = async () => {
    if (!tenant) return;
    setLoading(true);
    try {
      const data = await api.getLeadPipeline(tenant.id);
      setPipeline(data);
    } catch (err) {
      console.error("Failed to load leads:", err);
      toast("error", "Failed to load leads");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPipeline();
  }, [tenant]);

  const handleStageChange = async (leadId: string, newStage: LeadStage) => {
    if (!tenant) return;
    try {
      await api.updateLeadStage(tenant.id, leadId, newStage);
      await fetchPipeline();
    } catch (err) {
      console.error("Failed to update lead:", err);
      toast("error", "Failed to update lead stage");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Lead Pipeline</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Track and qualify leads from messaging channels
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={fetchPipeline} disabled={loading}>
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin")} /> Refresh
        </Button>
      </div>

      {/* Funnel KPIs */}
      {pipeline && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {PIPELINE_ORDER.map((stage) => {
            const config = STAGE_CONFIG[stage];
            const Icon = config.icon;
            return (
              <Card key={stage}>
                <CardContent className="pt-4 pb-3 text-center">
                  <Icon className="h-4 w-4 mx-auto mb-1.5 text-muted-foreground" />
                  <p className="text-2xl font-bold">{pipeline.byStage[stage]}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{config.label}</p>
                </CardContent>
              </Card>
            );
          })}
          <Card>
            <CardContent className="pt-4 pb-3 text-center">
              <TrendingUp className="h-4 w-4 mx-auto mb-1.5 text-muted-foreground" />
              <p className="text-2xl font-bold">{pipeline.conversionRate}%</p>
              <p className="text-xs text-muted-foreground mt-0.5">Conversion</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Lead List */}
      {pipeline && pipeline.recentLeads.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Leads</CardTitle>
            <CardDescription>{pipeline.total} total leads</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {pipeline.recentLeads.map((lead) => (
                <LeadRow
                  key={lead.id}
                  lead={lead}
                  onStageChange={handleStageChange}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : !loading ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Target className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm font-medium">No leads yet</p>
            <p className="text-xs mt-1">
              Leads are captured automatically when subscribers show purchase intent
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function LeadRow({
  lead,
  onStageChange,
}: {
  lead: Lead;
  onStageChange: (leadId: string, stage: LeadStage) => void;
}) {
  const config = STAGE_CONFIG[lead.stage];
  const currentIdx = PIPELINE_ORDER.indexOf(lead.stage);

  // Next stage options (can advance or mark lost)
  const nextStages = PIPELINE_ORDER.filter((_, i) => i > currentIdx && i < 4); // exclude "lost" from advance
  const canAdvance = lead.stage !== "converted" && lead.stage !== "lost" && nextStages.length > 0;

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm truncate">
            {lead.name ?? lead.phone}
          </span>
          <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", config.color)}>
            {config.label}
          </Badge>
        </div>
        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
          <span>{lead.phone}</span>
          <span className="capitalize">{lead.channel}</span>
          <span>Score: {lead.score}</span>
          <span>{timeAgo(new Date(lead.createdAt).getTime())}</span>
        </div>
      </div>

      {canAdvance && (
        <Button
          variant="ghost"
          size="sm"
          className="text-xs shrink-0"
          onClick={() => onStageChange(lead.id, nextStages[0])}
        >
          {STAGE_CONFIG[nextStages[0]].label} <ArrowRight className="h-3 w-3 ml-1" />
        </Button>
      )}

      {lead.stage !== "lost" && lead.stage !== "converted" && (
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-red-500 hover:text-red-600 shrink-0"
          onClick={() => onStageChange(lead.id, "lost")}
        >
          <UserX className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
}
