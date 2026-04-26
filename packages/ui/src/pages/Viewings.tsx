import { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  Eye,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import type { PropertyViewing, ViewingStatus } from "@/lib/types";

const statusConfig: Record<ViewingStatus, { label: string; color: string; icon: typeof Clock }> = {
  scheduled: { label: "Scheduled", color: "bg-blue-100 text-blue-700", icon: Clock },
  confirmed: { label: "Confirmed", color: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
  completed: { label: "Completed", color: "bg-gray-100 text-gray-700", icon: Eye },
  cancelled: { label: "Cancelled", color: "bg-red-100 text-red-700", icon: XCircle },
  no_show: { label: "No Show", color: "bg-amber-100 text-amber-700", icon: XCircle },
};

export default function Viewings() {
  const tenant = useAuthStore((s) => s.tenant);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data, status, refetch } = useApi<{ items: PropertyViewing[]; total: number }>(
    tenant ? () => api.listViewings(tenant.id, {
      status: statusFilter !== "all" ? (statusFilter as ViewingStatus) : undefined,
    }) : null,
    [statusFilter],
  );

  const viewings = data?.items ?? [];
  const loading = status === "loading";

  const handleConfirm = async (id: string) => {
    if (!tenant) return;
    await api.confirmViewing(tenant.id, id);
    refetch();
  };

  const handleCancel = async (id: string) => {
    if (!tenant) return;
    await api.cancelViewing(tenant.id, id);
    refetch();
  };

  const handleComplete = async (id: string) => {
    if (!tenant) return;
    await api.completeViewing(tenant.id, id);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Viewings</h1>
          <p className="text-sm text-muted-foreground">{data?.total ?? 0} total viewings</p>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="no_show">No Show</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="h-20 p-4" />
            </Card>
          ))}
        </div>
      ) : viewings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Calendar className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No viewings yet. Viewings are scheduled via the chat assistant.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {viewings.map((v) => {
            const cfg = statusConfig[v.status];
            const StatusIcon = cfg.icon;
            const canAct = v.status === "scheduled" || v.status === "confirmed";

            return (
              <Card key={v.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className={cn("flex h-10 w-10 items-center justify-center rounded-full", cfg.color)}>
                      <StatusIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-medium">
                        {v.subscriberName ?? "Anonymous"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {v.viewingDate}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {v.viewingTime}
                        </span>
                        {v.subscriberPhone && (
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {v.subscriberPhone}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Property: {v.propertyId}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={cn("text-xs", cfg.color)}>{cfg.label}</Badge>
                    {v.status === "scheduled" && (
                      <Button size="sm" variant="outline" onClick={() => handleConfirm(v.id)}>
                        Confirm
                      </Button>
                    )}
                    {canAct && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleComplete(v.id)}>
                          Complete
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleCancel(v.id)}>
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
