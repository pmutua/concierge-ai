import { Save, Globe, Palette, Bell, Lock, Database } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";

/**
 * Settings page — tenant branding, notifications, security, data preferences.
 */
export default function Settings() {
  const tenant = useAuthStore((s) => s.tenant);
  const [cooldownSeconds, setCooldownSeconds] = useState(5);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    api
      .getTenantSettings(tenant.id)
      .then((settings) => setCooldownSeconds(settings.copilotApprovalCooldownSeconds))
      .catch(() => setSaveMessage("Could not load tenant settings"));
  }, [tenant]);

  const saveCopilotSettings = async () => {
    if (!tenant) return;
    const normalized = Math.max(1, Math.min(60, Math.floor(cooldownSeconds || 5)));
    try {
      const result = await api.updateTenantSettings(tenant.id, {
        copilotApprovalCooldownSeconds: normalized,
      });
      setCooldownSeconds(result.copilotApprovalCooldownSeconds);
      setSaveMessage(`Copilot settings saved (${result.copilotApprovalCooldownSeconds}s cooldown)`);
    } catch {
      setSaveMessage("Failed to save Copilot settings");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Settings</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Configure your workspace preferences
        </p>
      </div>

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="branding">Branding</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>

        {/* General */}
        <TabsContent value="general" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="h-4 w-4 text-muted-foreground" />
                Business Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="bizName">Business Name</Label>
                  <Input id="bizName" defaultValue={tenant?.name ?? ""} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="adminEmail">Admin Email</Label>
                  <Input id="adminEmail" type="email" defaultValue={tenant?.adminEmail ?? ""} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="adminPhone">Admin Phone</Label>
                  <Input id="adminPhone" defaultValue={tenant?.adminPhone ?? ""} />
                </div>
              </div>
              <Button>
                <Save className="h-4 w-4 mr-2" />
                Save Changes
              </Button>
            </CardContent>
          </Card>

          {/* Data & Storage */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="h-4 w-4 text-muted-foreground" />
                Data & Storage
              </CardTitle>
              <CardDescription>Manage exported data and conversation storage</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm">Retain conversation history</span>
                <Switch defaultChecked />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Auto-export monthly reports</span>
                <Switch />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Branding */}
        <TabsContent value="branding" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Palette className="h-4 w-4 text-muted-foreground" />
                Brand Customization
              </CardTitle>
              <CardDescription>Customize your agent's appearance for subscribers</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="brandColor">Brand Color</Label>
                  <div className="flex items-center gap-2">
                    <Input id="brandColor" defaultValue="#2563EB" className="flex-1" />
                    <div className="h-10 w-10 rounded-md bg-primary border border-border" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="welcomeMsg">Welcome Message</Label>
                  <Input id="welcomeMsg" defaultValue="Welcome to our service! How can I help?" />
                </div>
              </div>
              <Button>
                <Save className="h-4 w-4 mr-2" />
                Save Branding
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-muted-foreground" />
                Notification Preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                "Payment failures",
                "New subscriber sign-ups",
                "Agent errors & escalations",
                "Credit limit warnings",
                "Weekly summary reports",
              ].map((label) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-sm">{label}</span>
                  <Switch defaultChecked />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security */}
        <TabsContent value="security" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="h-4 w-4 text-muted-foreground" />
                Security Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Two-Factor Authentication</p>
                  <p className="text-xs text-muted-foreground">Require 2FA for all team members</p>
                </div>
                <Switch />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">API Key Management</p>
                  <p className="text-xs text-muted-foreground">Generate and rotate API keys</p>
                </div>
                <Button variant="outline" size="sm">Manage Keys</Button>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Audit Logs</p>
                  <p className="text-xs text-muted-foreground">View all team actions</p>
                </div>
                <Button variant="outline" size="sm">View Logs</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Copilot Safety Controls</CardTitle>
              <CardDescription>Prevent duplicate approval commands from being executed too quickly</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 max-w-xs">
                <Label htmlFor="copilotCooldown">Approval Cooldown (seconds)</Label>
                <Input
                  id="copilotCooldown"
                  type="number"
                  min={1}
                  max={60}
                  value={cooldownSeconds}
                  onChange={(e) => setCooldownSeconds(Number(e.target.value || 5))}
                />
              </div>
              <Button onClick={saveCopilotSettings}>
                <Save className="h-4 w-4 mr-2" />
                Save Copilot Settings
              </Button>
              {saveMessage && <p className="text-xs text-muted-foreground">{saveMessage}</p>}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
