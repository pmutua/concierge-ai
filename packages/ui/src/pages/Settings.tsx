import { Save, Globe, Palette, Bell, Bot } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";
import type { TenantSettings } from "@/lib/types";

export default function Settings() {
  const tenant = useAuthStore((s) => s.tenant);
  const setTenant = useAuthStore((s) => s.setTenant);
  const { toast } = useToast();

  // Business info
  const [bizName, setBizName] = useState(tenant?.name ?? "");
  const [adminEmail, setAdminEmail] = useState(tenant?.adminEmail ?? "");
  const [adminPhone, setAdminPhone] = useState(tenant?.adminPhone ?? "");

  // Assistant config
  const [assistantName, setAssistantName] = useState("");
  const [tone, setTone] = useState<TenantSettings["tone"]>("friendly");
  const [language, setLanguage] = useState<TenantSettings["language"]>("en");
  const [welcomeMessage, setWelcomeMessage] = useState("Hello! How can I help you today?");
  const [escalationThreshold, setEscalationThreshold] = useState(0.3);
  const [maxAutoPayment, setMaxAutoPayment] = useState(10000);

  // Branding
  const [brandColor, setBrandColor] = useState("#2563EB");

  // Notifications
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    paymentFailures: true,
    escalations: true,
    newCustomers: true,
    weeklySummary: true,
  });

  useEffect(() => {
    if (!tenant) return;
    setBizName(tenant.name);
    setAdminEmail(tenant.adminEmail);
    setAdminPhone(tenant.adminPhone);

    api.getTenantSettings(tenant.id).then((s) => {
      setAssistantName(s.assistantName);
      setTone(s.tone);
      setLanguage(s.language);
      setWelcomeMessage(s.welcomeMessage);
      setEscalationThreshold(s.escalationThreshold);
      setMaxAutoPayment(s.maxAutoPayment);
      setBrandColor(s.brandColor);
      if ((s as unknown as Record<string, unknown>).notifications) {
        setNotifPrefs((s as unknown as Record<string, unknown>).notifications as Record<string, boolean>);
      }
    }).catch(() => {});
  }, [tenant]);

  const saveBusinessInfo = async () => {
    if (!tenant) return;
    try {
      await api.updateTenant(tenant.id, { name: bizName, adminEmail, adminPhone });
      setTenant({ ...tenant, name: bizName, adminEmail, adminPhone });
      toast("success", "Business info saved");
    } catch { toast("error", "Failed to save business info"); }
  };

  const saveAssistantConfig = async () => {
    if (!tenant) return;
    try {
      await api.updateTenantSettings(tenant.id, {
        assistantName,
        tone,
        language,
        welcomeMessage,
        escalationThreshold,
        maxAutoPayment,
        brandColor,
        businessHours: null,
      });
      toast("success", "Assistant settings saved");
    } catch { toast("error", "Failed to save assistant settings"); }
  };

  const saveNotifications = async () => {
    if (!tenant) return;
    try {
      await api.updateTenantSettings(tenant.id, { notifications: notifPrefs } as unknown as Partial<TenantSettings>);
      toast("success", "Notification preferences saved");
    } catch { toast("error", "Failed to save notification preferences"); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Settings</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Configure your business and assistant
        </p>
      </div>

      <Tabs defaultValue="business">
        <TabsList>
          <TabsTrigger value="business">Business</TabsTrigger>
          <TabsTrigger value="assistant">Assistant</TabsTrigger>
          <TabsTrigger value="branding">Branding</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
        </TabsList>

        {/* Business Info */}
        <TabsContent value="business" className="mt-4">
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
                  <Input id="bizName" value={bizName} onChange={(e) => setBizName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="adminEmail">Admin Email</Label>
                  <Input id="adminEmail" type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="adminPhone">Admin Phone</Label>
                  <Input id="adminPhone" value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} />
                </div>
              </div>
              <Button onClick={saveBusinessInfo}>
                <Save className="h-4 w-4 mr-2" /> Save Changes
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assistant Config */}
        <TabsContent value="assistant" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bot className="h-4 w-4 text-muted-foreground" />
                Assistant Configuration
              </CardTitle>
              <CardDescription>Control how your AI assistant behaves</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="assistantName">Assistant Name</Label>
                  <Input id="assistantName" placeholder="e.g., Amani" value={assistantName} onChange={(e) => setAssistantName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Tone</Label>
                  <Select value={tone} onValueChange={(v) => setTone(v as TenantSettings["tone"])}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="friendly">Friendly</SelectItem>
                      <SelectItem value="formal">Formal</SelectItem>
                      <SelectItem value="casual">Casual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Language</Label>
                  <Select value={language} onValueChange={(v) => setLanguage(v as TenantSettings["language"])}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="sw">Swahili</SelectItem>
                      <SelectItem value="both">Both</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="escalation">Escalation Sensitivity</Label>
                  <Input id="escalation" type="number" min={0} max={1} step={0.05} value={escalationThreshold} onChange={(e) => setEscalationThreshold(Number(e.target.value))} />
                  <p className="text-[10px] text-muted-foreground">Low (0.1) = escalate more often to a human · High (0.9) = AI handles more on its own</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxPay">Max Auto-Payment (KES)</Label>
                  <Input id="maxPay" type="number" value={maxAutoPayment} onChange={(e) => setMaxAutoPayment(Number(e.target.value))} />
                  <p className="text-[10px] text-muted-foreground">Payments above this amount will need your approval</p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="welcomeMsg">Welcome Message</Label>
                <Input id="welcomeMsg" value={welcomeMessage} onChange={(e) => setWelcomeMessage(e.target.value)} />
              </div>
              <Button onClick={saveAssistantConfig}>
                <Save className="h-4 w-4 mr-2" /> Save Assistant Settings
              </Button>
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
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="brandColor">Brand Color</Label>
                <div className="flex items-center gap-2">
                  <Input id="brandColor" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="flex-1 max-w-xs" />
                  <div className="h-10 w-10 rounded-md border border-border" style={{ backgroundColor: brandColor }} />
                </div>
              </div>
              <Button onClick={saveAssistantConfig}>
                <Save className="h-4 w-4 mr-2" /> Save Branding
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
              {([
                ["paymentFailures", "Payment failures"],
                ["escalations", "Escalated conversations"],
                ["newCustomers", "New customers"],
                ["weeklySummary", "Weekly summary reports"],
              ] as const).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-sm">{label}</span>
                  <Switch
                    checked={notifPrefs[key] ?? true}
                    onCheckedChange={(v) => setNotifPrefs({ ...notifPrefs, [key]: v })}
                  />
                </div>
              ))}
              <Button onClick={saveNotifications}>
                <Save className="h-4 w-4 mr-2" /> Save Notification Preferences
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
