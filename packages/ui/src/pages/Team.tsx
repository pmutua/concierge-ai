import { useEffect, useState } from "react";
import { Plus, Shield, Mail, MoreVertical } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/utils";
import type { UserRole } from "@/lib/types";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: "active" | "invited" | "disabled";
}

const roleBadgeVariant: Record<UserRole, "default" | "secondary" | "outline" | "warning"> = {
  owner: "default",
  manager: "secondary",
  staff: "outline",
  support: "warning",
};

/**
 * Team page — RBAC team management (owner, manager, staff, support).
 */
export default function Team() {
  const tenant = useAuthStore((s) => s.tenant);
  const [team, setTeam] = useState<TeamMember[]>([]);

  useEffect(() => {
    if (!tenant) return;
    api
      .listTeam(tenant.id)
      .then((r) => {
        setTeam(
          r.team.map((m) => ({
            id: m.id,
            name: m.name,
            email: m.email,
            role: (m.role as UserRole) ?? "staff",
            status: (m.status as TeamMember["status"]) ?? "active",
          })),
        );
      })
      .catch(console.error);
  }, [tenant]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Team</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage team members and roles
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Invite Member
        </Button>
      </div>

      {/* Role legend */}
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Shield className="h-3.5 w-3.5" />
        Roles:
        {(["owner", "manager", "staff", "support"] as UserRole[]).map((r) => (
          <Badge key={r} variant={roleBadgeVariant[r]} className="capitalize text-xs">
            {r}
          </Badge>
        ))}
      </div>

      {/* Team list */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{team.length} Members</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {team.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-md px-3 py-3 hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="text-xs bg-primary/10 text-primary">
                    {initials(m.name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Mail className="h-3 w-3" />
                    {m.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Badge variant={roleBadgeVariant[m.role]} className="capitalize text-xs">
                  {m.role}
                </Badge>
                <Badge
                  variant={m.status === "active" ? "success" : m.status === "invited" ? "warning" : "destructive"}
                  className="capitalize text-xs"
                >
                  {m.status}
                </Badge>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem>Change Role</DropdownMenuItem>
                    <DropdownMenuItem>Resend Invite</DropdownMenuItem>
                    <DropdownMenuItem className="text-error">Remove</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
