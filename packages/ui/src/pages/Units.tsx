import { useState } from "react";
import {
  Home,
  Plus,
  Users,
  Wrench,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import type { TenantUnit, UnitStatus, MaintenanceTicket, TicketStatus } from "@/lib/types";

const unitStatusColors: Record<UnitStatus, string> = {
  active: "bg-emerald-100 text-emerald-700",
  vacating: "bg-amber-100 text-amber-700",
  vacant: "bg-gray-100 text-gray-700",
};

const ticketStatusColors: Record<TicketStatus, string> = {
  open: "bg-red-100 text-red-700",
  in_progress: "bg-amber-100 text-amber-700",
  resolved: "bg-emerald-100 text-emerald-700",
  closed: "bg-gray-100 text-gray-700",
};

export default function Units() {
  const tenant = useAuthStore((s) => s.tenant);
  const [tab, setTab] = useState("units");
  const [unitFilter, setUnitFilter] = useState<string>("all");
  const [ticketFilter, setTicketFilter] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ unitNumber: "", monthlyRent: 0, securityDeposit: 0 });

  const { data: unitsData, status: unitsStatus, refetch: refetchUnits } = useApi<{ units: TenantUnit[] }>(
    tenant ? () => api.listUnits(tenant.id, unitFilter !== "all" ? (unitFilter as UnitStatus) : undefined) : null,
    [unitFilter],
  );

  const { data: ticketsData, status: ticketsStatus, refetch: refetchTickets } = useApi<{ items: MaintenanceTicket[]; total: number }>(
    tenant ? () => api.listMaintenanceTickets(tenant.id, {
      status: ticketFilter !== "all" ? (ticketFilter as TicketStatus) : undefined,
    }) : null,
    [ticketFilter],
  );

  const units = unitsData?.units ?? [];
  const tickets = ticketsData?.items ?? [];
  const unitsLoading = unitsStatus === "loading";
  const ticketsLoading = ticketsStatus === "loading";

  const occupied = units.filter((u) => u.status === "active").length;
  const occupancyRate = units.length > 0 ? Math.round((occupied / units.length) * 100) : 0;

  const openCreate = () => {
    setForm({ unitNumber: "", monthlyRent: 0, securityDeposit: 0 });
    setDialogOpen(true);
  };

  const handleCreateUnit = async () => {
    if (!tenant || !form.unitNumber || form.monthlyRent <= 0) return;
    setSaving(true);
    try {
      await api.createUnit(tenant.id, {
        unitNumber: form.unitNumber,
        monthlyRent: form.monthlyRent,
        securityDeposit: form.securityDeposit || form.monthlyRent,
      });
      setDialogOpen(false);
      refetchUnits();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (ticketId: string, status: TicketStatus) => {
    if (!tenant) return;
    await api.updateTicketStatus(tenant.id, ticketId, status);
    refetchTickets();
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Home className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-bold">{units.length}</p>
              <p className="text-sm text-muted-foreground">Total Units</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Users className="h-8 w-8 text-emerald-600" />
            <div>
              <p className="text-2xl font-bold">{occupancyRate}%</p>
              <p className="text-sm text-muted-foreground">Occupancy ({occupied}/{units.length})</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Wrench className="h-8 w-8 text-amber-600" />
            <div>
              <p className="text-2xl font-bold">{tickets.filter((t) => t.status === "open").length}</p>
              <p className="text-sm text-muted-foreground">Open Tickets</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="units">Units</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
          </TabsList>
          {tab === "units" && (
            <Button onClick={openCreate} size="sm">
              <Plus className="mr-1 h-4 w-4" /> Add Unit
            </Button>
          )}
        </div>

        {/* Units Tab */}
        <TabsContent value="units" className="space-y-4">
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Occupied</SelectItem>
              <SelectItem value="vacant">Vacant</SelectItem>
              <SelectItem value="vacating">Vacating</SelectItem>
            </SelectContent>
          </Select>

          {unitsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse"><CardContent className="h-16 p-4" /></Card>
              ))}
            </div>
          ) : units.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Home className="mb-4 h-12 w-12 text-muted-foreground" />
                <p className="text-muted-foreground">No units yet. Add your first unit.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {units.map((u) => (
                <Card key={u.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Unit {u.unitNumber}</h3>
                      <Badge className={cn("text-xs", unitStatusColors[u.status])}>
                        {u.status === "active" ? "Occupied" : u.status}
                      </Badge>
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                      <p>Rent: KES {u.monthlyRent.toLocaleString("en-KE")}/mo</p>
                      <p>Deposit: KES {u.securityDeposit.toLocaleString("en-KE")}</p>
                      {u.leaseEnd && (
                        <p>Lease ends: {u.leaseEnd}</p>
                      )}
                      <p>Reminder day: {u.reminderDay}{u.reminderDay === 1 ? "st" : u.reminderDay === 2 ? "nd" : u.reminderDay === 3 ? "rd" : "th"}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Maintenance Tab */}
        <TabsContent value="maintenance" className="space-y-4">
          <Select value={ticketFilter} onValueChange={setTicketFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>

          {ticketsLoading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <Card key={i} className="animate-pulse"><CardContent className="h-16 p-4" /></Card>
              ))}
            </div>
          ) : tickets.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Wrench className="mb-4 h-12 w-12 text-muted-foreground" />
                <p className="text-muted-foreground">No maintenance tickets. Tenants can report issues via chat.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <Card key={t.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge className={cn("text-xs", ticketStatusColors[t.status])}>
                          {t.status.replace("_", " ")}
                        </Badge>
                        <Badge variant="outline" className="text-xs capitalize">{t.category}</Badge>
                        <Badge variant="outline" className="text-xs capitalize">{t.priority}</Badge>
                      </div>
                      <p className="mt-1 text-sm">{t.description}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Unit: {t.unitId} · {new Date(t.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {t.status === "open" && (
                        <Button size="sm" variant="outline" onClick={() => handleUpdateTicket(t.id, "in_progress")}>
                          Start
                        </Button>
                      )}
                      {t.status === "in_progress" && (
                        <Button size="sm" variant="outline" onClick={() => handleUpdateTicket(t.id, "resolved")}>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Resolve
                        </Button>
                      )}
                      {t.status === "resolved" && (
                        <Button size="sm" variant="ghost" onClick={() => handleUpdateTicket(t.id, "closed")}>
                          Close
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Unit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Unit</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Unit Number</Label>
              <Input value={form.unitNumber} onChange={(e) => setForm({ ...form, unitNumber: e.target.value })} placeholder="A1" />
            </div>
            <div className="grid gap-2">
              <Label>Monthly Rent (KES)</Label>
              <Input type="number" min={0} value={form.monthlyRent} onChange={(e) => setForm({ ...form, monthlyRent: Number(e.target.value) })} />
            </div>
            <div className="grid gap-2">
              <Label>Security Deposit (KES)</Label>
              <Input type="number" min={0} value={form.securityDeposit} onChange={(e) => setForm({ ...form, securityDeposit: Number(e.target.value) })} placeholder="Same as rent if empty" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateUnit} disabled={saving || !form.unitNumber || form.monthlyRent <= 0}>
              {saving ? "Saving..." : "Add Unit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
