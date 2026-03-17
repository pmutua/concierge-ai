import { useEffect } from "react";
import {
  MessageSquare,
  Plus,
  CheckCircle2,
  XCircle,
  Activity,
  ExternalLink,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { timeAgo, cn } from "@/lib/utils";
import type { ChannelConfig, ChannelType } from "@/lib/types";

const channelMeta: Record<ChannelType, { label: string; color: string }> = {
  whatsapp: { label: "WhatsApp", color: "text-mpesa" },
  telegram: { label: "Telegram", color: "text-info" },
  ussd: { label: "USSD", color: "text-warning" },
  web: { label: "Web Chat", color: "text-primary" },
};

/**
 * Channels page — manage WhatsApp, Telegram, USSD, and web chat integrations.
 * Shows webhook health, message rates, and connection status.
 */
export default function Channels() {
  const tenant = useAuthStore((s) => s.tenant);
  const channels = useTenantStore((s) => s.channels);
  const setChannels = useTenantStore((s) => s.setChannels);

  useEffect(() => {
    if (!tenant) return;
    api
      .listChannels(tenant.id)
      .then((r) => setChannels(r.channels))
      .catch(console.error);
  }, [tenant, setChannels]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Channels</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage messaging channel integrations
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add Channel
        </Button>
      </div>

      {/* Channel cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {channels.map((ch) => (
          <ChannelCard key={ch.id} channel={ch} />
        ))}
        {channels.length === 0 && (
          <Card className="md:col-span-2">
            <CardContent className="flex flex-col items-center py-16 text-muted-foreground">
              <MessageSquare className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm">No channels configured</p>
              <p className="text-xs mt-1">Add a WhatsApp or Telegram channel to get started</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function ChannelCard({ channel }: { channel: ChannelConfig }) {
  const meta = channelMeta[channel.channelType];

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className={cn("text-base flex items-center gap-2", meta.color)}>
            <MessageSquare className="h-4 w-4" />
            {meta.label}
          </CardTitle>
          <Switch checked={channel.status === "active"} aria-label={`Toggle ${meta.label}`} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Identifier / number */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Identifier</span>
          <span className="font-mono text-xs">{channel.identifier}</span>
        </div>

        {/* Webhook health */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Webhook</span>
          <span className="flex items-center gap-1">
            {channel.webhookHealthy ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Healthy
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5 text-error" /> Unhealthy
              </>
            )}
          </span>
        </div>

        {/* Message rate */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Messages/hr</span>
          <span className="flex items-center gap-1">
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
            {channel.messagesPerHour}
          </span>
        </div>

        {/* Last activity */}
        {channel.lastActivity && (
          <p className="text-xs text-muted-foreground text-right">
            Last activity: {timeAgo(channel.lastActivity)}
          </p>
        )}

        {/* Status badge + configure */}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <Badge
            variant={
              channel.status === "active"
                ? "success"
                : channel.status === "pending"
                  ? "warning"
                  : "destructive"
            }
            className="capitalize"
          >
            {channel.status}
          </Badge>
          <Button variant="ghost" size="sm" className="text-xs">
            <ExternalLink className="h-3 w-3 mr-1" />
            Configure
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
