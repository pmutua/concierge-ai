import { useEffect, useState } from "react";import { useEffect, useState } from "react";






































































































































}  );    </Card>      </CardContent>        </div>          </Button>            Test            <Power className="h-3 w-3 mr-1" />          <Button variant="ghost" size="sm" className="text-xs">          </Button>            Configure            <Settings className="h-3 w-3 mr-1" />          <Button variant="ghost" size="sm" className="text-xs">        <div className="flex items-center gap-2 pt-2 border-t border-border">        {/* Actions */}        </div>          </div>            ))}              </Badge>                {intent}              <Badge key={intent} variant="outline" className="text-[11px]">            {agent.triggerIntents.map((intent) => (          <div className="flex flex-wrap gap-1">          </p>            <Info className="h-3 w-3" /> Trigger Intents          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">        <div>        {/* Trigger intents */}        </div>          <span className="capitalize">{agent.workflowClass.replace("_", " ").toLowerCase()}</span>          <Zap className="h-3 w-3" />        <div className="flex items-center gap-2 text-xs text-muted-foreground">        {/* Workflow class */}      <CardContent className="space-y-3">      </CardHeader>        </CardDescription>          </Badge>            {agent.workflowType.replace("_", " ").toLowerCase()}          <Badge variant="outline" className="text-xs">          </Badge>            {agent.source}          <Badge variant="secondary" className="text-xs capitalize">        <CardDescription className="flex items-center gap-2">        </div>          <Switch checked={agent.enabled} aria-label={`Toggle ${agent.name}`} />          <CardTitle className="text-base">{agent.name}</CardTitle>        <div className="flex items-center justify-between">      <CardHeader className="pb-3">    <Card className="hover:shadow-md transition-shadow">  return (function SubAgentCard({ agent }: { agent: SubAgent }) {}  );    </div>      </Tabs>        </TabsContent>          </div>            )}              </p>                No agents in this category              <p className="text-sm text-muted-foreground col-span-full py-8 text-center">            {filtered.length === 0 && (            ))}              <SubAgentCard key={agent.id} agent={agent} />            {filtered.map((agent) => (          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">        <TabsContent value={activeTab} className="mt-4">        </TabsList>          <TabsTrigger value="custom">Custom</TabsTrigger>          <TabsTrigger value="marketplace">Marketplace</TabsTrigger>          <TabsTrigger value="kynes">Kynes Built-in</TabsTrigger>          <TabsTrigger value="active">Active</TabsTrigger>          <TabsTrigger value="all">All ({subAgents.length})</TabsTrigger>        <TabsList>      <Tabs value={activeTab} onValueChange={setActiveTab}>      {/* Filter tabs */}      </div>        </Button>          Add Custom Agent          <Plus className="h-4 w-4 mr-2" />        <Button>        </div>          </p>            Configure and manage your domain sub-agents          <p className="text-sm text-muted-foreground mt-1">          <h2 className="text-xl font-semibold">Agent Builder</h2>        <div>      <div className="flex items-center justify-between">      {/* Header */}    <div className="space-y-6">  return (        : subAgents.filter((a) => a.source === activeTab);        ? subAgents.filter((a) => a.enabled)      : activeTab === "active"      ? subAgents    activeTab === "all"  const filtered =  }, [tenant, setSubAgents]);      .catch(console.error);      .then((r) => setSubAgents(r.subAgents))      .listSubAgents(tenant.domainId)    api    if (!tenant) return;  useEffect(() => {  const [activeTab, setActiveTab] = useState("all");  const setSubAgents = useAgentStore((s) => s.setSubAgents);  const subAgents = useAgentStore((s) => s.subAgents);  const tenant = useAuthStore((s) => s.tenant);export default function AgentBuilder() { */ * shows available sub-agents with intent triggers, allows enabling/disabling. * Implements P5 (Capability Discovery & Guided Delegation): * Agent Builder — No-code agent configuration & management./**import type { SubAgent } from "@/lib/types";import { api } from "@/api/client";import { useAgentStore } from "@/stores/agents";import { useAuthStore } from "@/stores/auth";import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";import { Switch } from "@/components/ui/switch";import { Badge } from "@/components/ui/badge";import { Button } from "@/components/ui/button";import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";import { Plus, Settings, Power, Zap, Info } from "lucide-react";import { Bot, Plus, Settings, ToggleLeft, ToggleRight, Zap } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { useAgentStore } from "@/stores/agents";
import { api } from "@/api/client";
import { cn } from "@/lib/utils";
import type { SubAgent } from "@/lib/types";

/**
 * Agent Builder — No-Code configuration for sub-agents.
 * Implements P5 (Capability Discovery & Guided Delegation):
 *   - Shows all available sub-agents grouped by source
 *   - Toggle enable/disable per sub-agent
 *   - Preview trigger intents and workflow types
 */
export default function AgentBuilder() {
  const tenant = useAuthStore((s) => s.tenant);
  const subAgents = useAgentStore((s) => s.subAgents);
  const setSubAgents = useAgentStore((s) => s.setSubAgents);

  useEffect(() => {
    if (!tenant) return;
    api
      .listSubAgents(tenant.domainId)
      .then((r) => setSubAgents(r.subAgents))
      .catch(console.error);
  }, [tenant, setSubAgents]);

  const kynes = subAgents.filter((a) => a.source === "kynes");
  const marketplace = subAgents.filter((a) => a.source === "marketplace");
  const custom = subAgents.filter((a) => a.source === "custom");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Agent Builder</h2>
          <p className="text-sm text-muted-foreground">
            Configure the AI sub-agents that power your business domain
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" /> Custom Agent
        </Button>
      </div>

      {/* Tabs by source */}
      <Tabs defaultValue="kynes">
        <TabsList>
          <TabsTrigger value="kynes">
            Kynes Built-In ({kynes.length})
          </TabsTrigger>
          <TabsTrigger value="marketplace">
            Marketplace ({marketplace.length})
          </TabsTrigger>
          <TabsTrigger value="custom">
            Custom ({custom.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="kynes" className="mt-4">
          <SubAgentGrid agents={kynes} />
        </TabsContent>
        <TabsContent value="marketplace" className="mt-4">
          <SubAgentGrid agents={marketplace} />
        </TabsContent>
        <TabsContent value="custom" className="mt-4">
          <SubAgentGrid agents={custom} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SubAgentGrid({ agents }: { agents: SubAgent[] }) {
  if (agents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Bot className="h-10 w-10 mb-3 opacity-50" />
        <p className="text-sm">No agents in this category</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {agents.map((agent) => (
        <SubAgentCard key={agent.id} agent={agent} />
      ))}
    </div>
  );
}

function SubAgentCard({ agent }: { agent: SubAgent }) {
  const [enabled, setEnabled] = useState(agent.enabled);

  const workflowBadge =
    agent.workflowType === "SINGLE_TURN"
      ? "secondary"
      : agent.workflowType === "MULTI_TURN"
        ? "default"
        : "warning";

  return (
    <Card className={cn(!enabled && "opacity-60")}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm">{agent.name}</CardTitle>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            aria-label={`Toggle ${agent.name}`}
          />
        </div>
        <CardDescription className="text-xs capitalize">
          {agent.domainId.replace("-", " ")} • {agent.workflowClass.replace("_", " ").toLowerCase()}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Workflow type badge */}
        <Badge variant={workflowBadge} className="text-[10px]">
          {agent.workflowType.replace("_", " ")}
        </Badge>

        {/* Trigger intents */}
        <div>
          <p className="text-xs text-muted-foreground mb-1">Trigger Intents</p>
          <div className="flex flex-wrap gap-1">
            {agent.triggerIntents.slice(0, 4).map((intent) => (
              <span
                key={intent}
                className="text-[10px] bg-muted rounded-full px-2 py-0.5 text-muted-foreground"
              >
                {intent}
              </span>
            ))}
            {agent.triggerIntents.length > 4 && (
              <span className="text-[10px] text-muted-foreground">
                +{agent.triggerIntents.length - 4} more
              </span>
            )}
          </div>
        </div>

        {/* Configure button */}
        <Button variant="outline" size="sm" className="w-full">
          <Settings className="h-3.5 w-3.5 mr-1.5" /> Configure
        </Button>
      </CardContent>
    </Card>
  );
}
