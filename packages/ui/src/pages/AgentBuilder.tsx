import { useEffect, useState } from "react";
import { Plus, Settings, Power, Zap, Info, FlaskConical } from "lucide-react";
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
import { useCopilotActions } from "@/hooks/use-copilot-actions";
import { api } from "@/api/client";
import type { SubAgent } from "@/lib/types";

/**
 * Agent Builder — No-code agent configuration & management.
 * Implements P5 (Capability Discovery & Guided Delegation):
 * shows available sub-agents with intent triggers, allows enabling/disabling.
 */
export default function AgentBuilder() {
  const tenant = useAuthStore((s) => s.tenant);
  const subAgents = useAgentStore((s) => s.subAgents);
  const setSubAgents = useAgentStore((s) => s.setSubAgents);
  const [activeTab, setActiveTab] = useState("all");
  const { runAgentTest } = useCopilotActions();

  useEffect(() => {
    if (!tenant) return;
    api
      .listSubAgents(tenant.domainId)
      .then((r) => setSubAgents(r.subAgents))
      .catch(console.error);
  }, [tenant, setSubAgents]);

  const toggleAgent = (agentId: string, enabled: boolean) => {
    setSubAgents(
      subAgents.map((agent) =>
        agent.id === agentId ? { ...agent, enabled } : agent,
      ),
    );
  };

  const filtered =
    activeTab === "all"
      ? subAgents
      : activeTab === "active"
        ? subAgents.filter((a) => a.enabled)
        : subAgents.filter((a) => a.source === activeTab);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Agent Builder</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Configure and manage your domain sub-agents
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => runAgentTest()}>
            <FlaskConical className="h-4 w-4 mr-2" />
            Test Agents
          </Button>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Custom Agent
          </Button>
        </div>
      </div>

      {/* Filter tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all">All ({subAgents.length})</TabsTrigger>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="kynes">Kynes Built-in</TabsTrigger>
          <TabsTrigger value="marketplace">Marketplace</TabsTrigger>
          <TabsTrigger value="custom">Custom</TabsTrigger>
        </TabsList>
        <TabsContent value={activeTab} className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((agent) => (
              <SubAgentCard
                key={agent.id}
                agent={agent}
                onToggle={toggleAgent}
                onTest={runAgentTest}
              />
            ))}
            {filtered.length === 0 && (
              <p className="text-sm text-muted-foreground col-span-full py-8 text-center">
                No agents in this category
              </p>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SubAgentCard({
  agent,
  onToggle,
  onTest,
}: {
  agent: SubAgent;
  onToggle: (agentId: string, enabled: boolean) => void;
  onTest: (agentName?: string) => void;
}) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{agent.name}</CardTitle>
          <Switch
            checked={agent.enabled}
            onCheckedChange={(checked) => onToggle(agent.id, checked)}
            aria-label={`Toggle ${agent.name}`}
          />
        </div>
        <CardDescription className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs capitalize">
            {agent.source}
          </Badge>
          <Badge variant="outline" className="text-xs">
            {agent.workflowType.replace("_", " ").toLowerCase()}
          </Badge>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Workflow class */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Zap className="h-3 w-3" />
          <span className="capitalize">
            {agent.workflowClass.replace("_", " ").toLowerCase()}
          </span>
        </div>
        {/* Trigger intents */}
        <div>
          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
            <Info className="h-3 w-3" /> Trigger Intents
          </p>
          <div className="flex flex-wrap gap-1">
            {agent.triggerIntents.map((intent) => (
              <Badge key={intent} variant="outline" className="text-[11px]">
                {intent}
              </Badge>
            ))}
          </div>
        </div>
        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t border-border">
          <Button variant="ghost" size="sm" className="text-xs">
            <Settings className="h-3 w-3 mr-1" />
            Configure
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs"
            onClick={() => onTest(agent.name)}
          >
            <Power className="h-3 w-3 mr-1" />
            Test
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
