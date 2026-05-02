import { useState } from "react";
import {
  MessageSquare,
  Plus,
  CheckCircle2,
  XCircle,
  Activity,
  ExternalLink,
  Copy,
  Link,
  Info,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/auth";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@/components/ui/toast";
import { api } from "@/api/client";
import { timeAgo, cn } from "@/lib/utils";
import type { ChannelConfig, ChannelType } from "@/lib/types";

const TELEGRAM_BOT = "MyConcierge254Bot";
const WORKER_URL = "https://concierge-ai.pmutua.workers.dev";

const channelMeta: Record<ChannelType, { label: string; color: string; icon: string }> = {
  whatsapp: { label: "WhatsApp", color: "text-mpesa", icon: "📱" },
  telegram: { label: "Telegram", color: "text-info", icon: "✈️" },
  sms: { label: "SMS", color: "text-warning", icon: "💬" },
  web: { label: "Web Chat", color: "text-primary", icon: "🌐" },
};

/**
 * Channels page — manage WhatsApp, Telegram, SMS, and web chat integrations.
 * Shows webhook health, message rates, deep links, and setup guidance.
 */
export default function Channels() {
  const tenant = useAuthStore((s) => s.tenant);
  const { toast } = useToast();
  const { data, refetch } = useApi(
    tenant ? () => api.listChannels(tenant.id) : null,
    [tenant?.id],
  );
  const channels = data?.channels ?? [];
  const tenantSlug = data?.tenantSlug ?? "";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [configChannel, setConfigChannel] = useState<ChannelConfig | null>(null);
  const [newType, setNewType] = useState<string>("telegram");
  const [newIdentifier, setNewIdentifier] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  // Auto-fill identifier based on channel type
  const getAutoIdentifier = (type: string): string => {
    if (!tenantSlug) return "";
    switch (type) {
      case "telegram": return `tg:${tenant?.id ?? ""}`;
      case "web": return `web:${tenant?.id ?? ""}`;
      default: return "";
    }
  };

  const handleAddChannel = async () => {
    if (!tenant) return;
    const identifier = newIdentifier || getAutoIdentifier(newType);
    if (!identifier) return;
    setSaving(true);
    try {
      await api.createChannel(tenant.id, { channelType: newType, identifier });
      refetch();
      setDialogOpen(false);
      setNewIdentifier("");
    } catch (e) {
      console.error(e);
      toast("error", "Failed to add channel");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChannel = async (channelId: string, currentlyActive: boolean) => {
    if (!tenant) return;
    const newStatus = currentlyActive ? "suspended" : "active";
    try {
      await api.updateChannel(tenant.id, channelId, { status: newStatus });
      refetch();
    } catch (e) {
      console.error(e);
      toast("error", "Failed to update channel");
    }
  };

  // Derive deep links
  const telegramDeepLink = tenantSlug ? `https://t.me/${TELEGRAM_BOT}?start=${tenantSlug}` : "";
  const webChatLink = tenantSlug ? `${WORKER_URL}/api/chat/${tenantSlug}/info` : "";
  const whatsappWebhookUrl = `${WORKER_URL}/webhooks/whatsapp`;
  const telegramWebhookUrl = `${WORKER_URL}/webhooks/telegram`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Channels</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Connect messaging channels so your subscribers can reach your AI assistant
          </p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Channel
        </Button>
      </div>

      {/* Quick Links — shown when tenant has a slug */}
      {tenantSlug && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Link className="h-4 w-4" />
              Quick Links — Share with your subscribers
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {telegramDeepLink && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-20 shrink-0">Telegram</span>
                <code className="text-xs bg-muted px-2 py-1 rounded flex-1 truncate">{telegramDeepLink}</code>
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => handleCopy(telegramDeepLink, "telegram")}>
                  <Copy className="h-3 w-3" />
                  {copied === "telegram" ? <span className="text-xs ml-1">Copied!</span> : null}
                </Button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground w-20 shrink-0">Web Chat</span>
              <code className="text-xs bg-muted px-2 py-1 rounded flex-1 truncate">{webChatLink}</code>
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => handleCopy(webChatLink, "webchat")}>
                <Copy className="h-3 w-3" />
                {copied === "webchat" ? <span className="text-xs ml-1">Copied!</span> : null}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Add Channel Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Channel</DialogTitle>
            <DialogDescription>Connect a new messaging channel to your AI assistant</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Channel Type</Label>
              <Select value={newType} onValueChange={(v) => { setNewType(v); setNewIdentifier(""); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="telegram">Telegram</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="web">Web Chat</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Channel-specific setup guidance */}
            <div className="rounded-md border p-3 space-y-2 text-sm">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-info mt-0.5 shrink-0" />
                <div className="space-y-1">
                  {newType === "telegram" && (
                    <>
                      <p className="font-medium">Telegram Setup</p>
                      <p className="text-muted-foreground">
                        Your business uses the shared Concierge bot <code className="bg-muted px-1 rounded">@{TELEGRAM_BOT}</code>.
                        Subscribers connect via your unique deep link. No extra bot setup needed.
                      </p>
                      {tenantSlug && (
                        <div className="mt-2 bg-muted rounded px-2 py-1">
                          <span className="text-xs">Deep link: </span>
                          <code className="text-xs font-mono">t.me/{TELEGRAM_BOT}?start={tenantSlug}</code>
                        </div>
                      )}
                    </>
                  )}
                  {newType === "whatsapp" && (
                    <>
                      <p className="font-medium">WhatsApp Business Setup</p>
                      <ol className="text-muted-foreground space-y-1 list-decimal ml-4">
                        <li>Create a Meta Business App at <span className="font-mono text-xs">developers.facebook.com</span></li>
                        <li>Add the WhatsApp product and get a <strong>Phone Number ID</strong></li>
                        <li>Set your webhook URL to: <code className="bg-muted px-1 rounded text-xs">{whatsappWebhookUrl}</code></li>
                        <li>Enter your Phone Number ID below as the identifier</li>
                        <li>Set <code className="bg-muted px-1 rounded text-xs">WHATSAPP_VERIFY_TOKEN</code> and <code className="bg-muted px-1 rounded text-xs">WHATSAPP_API_TOKEN</code> as worker secrets</li>
                      </ol>
                    </>
                  )}
                  {newType === "web" && (
                    <>
                      <p className="font-medium">Web Chat</p>
                      <p className="text-muted-foreground">
                        Web chat works automatically. Your subscribers can chat at the public endpoint.
                        Share this URL or embed it in your website.
                      </p>
                      {tenantSlug && (
                        <div className="mt-2 bg-muted rounded px-2 py-1">
                          <span className="text-xs">Chat URL: </span>
                          <code className="text-xs font-mono">{WORKER_URL}/api/chat/{tenantSlug}/info</code>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ch-id">Identifier</Label>
              <Input
                id="ch-id"
                placeholder={
                  newType === "whatsapp" ? "Phone Number ID from Meta" :
                  newType === "telegram" ? getAutoIdentifier("telegram") || `tg:your_tenant_id` :
                  newType === "web" ? getAutoIdentifier("web") || `web:your_tenant_id` :
                  "identifier"
                }
                value={newIdentifier || (newType !== "whatsapp" ? getAutoIdentifier(newType) : "")}
                onChange={(e) => setNewIdentifier(e.target.value)}
                readOnly={newType === "telegram" || newType === "web"}
                className={newType !== "whatsapp" ? "bg-muted" : ""}
              />
              {(newType === "telegram" || newType === "web") && (
                <p className="text-xs text-muted-foreground">Auto-generated from your tenant ID</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAddChannel} disabled={saving || (newType === "whatsapp" && !newIdentifier)}>
              {saving ? "Adding..." : "Add Channel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Channel cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {channels.map((ch) => (
          <ChannelCard
            key={ch.id}
            channel={ch}
            tenantSlug={tenantSlug}
            onToggle={handleToggleChannel}
            onConfigure={setConfigChannel}
          />
        ))}
        {channels.length === 0 && (
          <Card className="md:col-span-2">
            <CardContent className="flex flex-col items-center py-16 text-muted-foreground">
              <MessageSquare className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm">No channels configured</p>
              <p className="text-xs mt-1">Add a Telegram or WhatsApp channel to get started</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Configure Channel Dialog */}
      <Dialog open={!!configChannel} onOpenChange={(open) => !open && setConfigChannel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Channel Configuration</DialogTitle>
            <DialogDescription>
              {configChannel ? channelMeta[configChannel.channelType]?.label : ""} channel details
            </DialogDescription>
          </DialogHeader>
          {configChannel && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Channel Type</Label>
                <Input value={channelMeta[configChannel.channelType]?.label ?? configChannel.channelType} readOnly />
              </div>
              <div className="space-y-2">
                <Label>Identifier</Label>
                <Input value={configChannel.identifier} readOnly className="font-mono" />
              </div>

              {/* Webhook URL */}
              {(configChannel.channelType === "telegram" || configChannel.channelType === "whatsapp") && (
                <div className="space-y-2">
                  <Label>Webhook URL</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={configChannel.channelType === "telegram" ? telegramWebhookUrl : whatsappWebhookUrl}
                      readOnly
                      className="font-mono text-xs"
                    />
                    <Button
                      variant="ghost" size="sm"
                      onClick={() => handleCopy(
                        configChannel.channelType === "telegram" ? telegramWebhookUrl : whatsappWebhookUrl,
                        "webhook",
                      )}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Telegram deep link */}
              {configChannel.channelType === "telegram" && telegramDeepLink && (
                <div className="space-y-2">
                  <Label>Subscriber Deep Link</Label>
                  <div className="flex items-center gap-2">
                    <Input value={telegramDeepLink} readOnly className="font-mono text-xs" />
                    <Button variant="ghost" size="sm" onClick={() => handleCopy(telegramDeepLink, "deeplink")}>
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Share this link so subscribers can start chatting with your assistant on Telegram</p>
                </div>
              )}

              {/* Web chat link */}
              {configChannel.channelType === "web" && webChatLink && (
                <div className="space-y-2">
                  <Label>Public Chat Endpoint</Label>
                  <div className="flex items-center gap-2">
                    <Input value={webChatLink} readOnly className="font-mono text-xs" />
                    <Button variant="ghost" size="sm" onClick={() => handleCopy(webChatLink, "weblink")}>
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label>Connection</Label>
                <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted rounded-md px-3 py-2">
                  {configChannel.status === "active" ? (
                    <><CheckCircle2 className="h-4 w-4 text-success" /><span>Webhook active — receiving messages</span></>
                  ) : (
                    <><XCircle className="h-4 w-4 text-warning" /><span>Channel is {configChannel.status}</span></>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={configChannel.status === "active" ? "success" : configChannel.status === "pending" ? "warning" : "destructive"} className="capitalize">
                  {configChannel.status}
                </Badge>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfigChannel(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChannelCard({
  channel,
  tenantSlug,
  onToggle,
  onConfigure,
}: {
  channel: ChannelConfig;
  tenantSlug: string;
  onToggle: (id: string, active: boolean) => void;
  onConfigure: (ch: ChannelConfig) => void;
}) {
  const meta = channelMeta[channel.channelType];

  // Show the deep link inline for Telegram channels
  const deepLink = channel.channelType === "telegram" && tenantSlug
    ? `t.me/${TELEGRAM_BOT}?start=${tenantSlug}`
    : null;

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className={cn("text-base flex items-center gap-2", meta.color)}>
            <MessageSquare className="h-4 w-4" />
            {meta.label}
          </CardTitle>
          <Switch
            checked={channel.status === "active"}
            onCheckedChange={() => onToggle(channel.id, channel.status === "active")}
            aria-label={`Toggle ${meta.label}`}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Identifier */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Identifier</span>
          <span className="font-mono text-xs">{channel.identifier}</span>
        </div>

        {/* Deep link for Telegram */}
        {deepLink && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Deep Link</span>
            <a
              href={`https://${deepLink}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-info hover:underline truncate max-w-[200px]"
            >
              {deepLink}
            </a>
          </div>
        )}

        {/* Connection health */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Connection</span>
          <span className="flex items-center gap-1">
            {channel.webhookHealthy ? (
              <><CheckCircle2 className="h-3.5 w-3.5 text-success" /> Connected</>
            ) : (
              <><XCircle className="h-3.5 w-3.5 text-error" /> Disconnected</>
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
        {channel.lastActivity ? (
          <p className="text-xs text-muted-foreground text-right">
            Last activity: {timeAgo(channel.lastActivity)}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground text-right">No messages yet</p>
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
          <Button variant="ghost" size="sm" className="text-xs" onClick={() => onConfigure(channel)}>
            <ExternalLink className="h-3 w-3 mr-1" />
            Configure
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
