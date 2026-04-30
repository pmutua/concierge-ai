import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MessageSquare,
  BookOpen,
  CreditCard,
  Settings,
  Rocket,
  ChevronRight,
  ChevronLeft,
  Check,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { PlanTier, DomainType } from "@/lib/types";
import { DOMAIN_OPTIONS } from "@/lib/types";
import { api } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/components/ui/toast";

// ---------------------------------------------------------------------------
// Step definitions — per product spec
// ---------------------------------------------------------------------------

const STEPS = [
  { id: 1, title: "Connect WhatsApp", icon: MessageSquare },
  { id: 2, title: "Upload Knowledge", icon: BookOpen },
  { id: 3, title: "Payment Details", icon: CreditCard },
  { id: 4, title: "Configure Assistant", icon: Settings },
  { id: 5, title: "Go Live", icon: Rocket },
] as const;

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface OnboardingForm {
  businessName: string;
  adminEmail: string;
  adminPhone: string;
  domain: DomainType;
  plan: PlanTier;
  whatsappPhoneNumberId: string;
  whatsappApiToken: string;
  mpesaPaybill: string;
  mpesaPasskey: string;
  assistantName: string;
  tone: "formal" | "friendly" | "casual";
  language: "en" | "sw" | "both";
  welcomeMessage: string;
  brandColor: string;
}

const initialForm: OnboardingForm = {
  businessName: "",
  adminEmail: "",
  adminPhone: "",
  domain: "hotel",
  plan: "starter",
  whatsappPhoneNumberId: "",
  whatsappApiToken: "",
  mpesaPaybill: "",
  mpesaPasskey: "",
  assistantName: "",
  tone: "friendly",
  language: "en",
  welcomeMessage: "Hello! How can I help you today?",
  brandColor: "#2563EB",
};

export default function Onboarding() {
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const setTenant = useAuthStore((s) => s.setTenant);
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<OnboardingForm>(initialForm);
  const [deploying, setDeploying] = useState(false);

  const update = <K extends keyof OnboardingForm>(key: K, value: OnboardingForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const progress = (step / STEPS.length) * 100;
  const canNext = validateStep(step, form);

  const handleDeploy = async () => {
    setDeploying(true);
    try {
      const { tenantId } = await api.createTenant(form);
      const raw = await api.getTenant(tenantId) as unknown as Record<string, unknown>;

      setUser(
        { email: form.adminEmail, name: form.businessName, role: "owner" },
        "dev-token",
      );
      setTenant({
        id: String(raw.id ?? tenantId),
        name: String(raw.name ?? form.businessName),
        plan: (raw.plan ?? form.plan) as PlanTier,
        status: (raw.status ?? "active") as "active" | "onboarding" | "suspended",
        adminEmail: String(raw.adminEmail ?? raw.admin_email ?? form.adminEmail),
        adminPhone: String(raw.adminPhone ?? raw.admin_phone ?? form.adminPhone),
        createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
      });
      navigate("/dashboard");
    } catch (err) {
      console.error("Onboarding failed", err);
      toast("error", "Deployment failed. Please try again.");
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="min-h-screen bg-muted flex flex-col">
      <header className="flex items-center justify-between px-6 h-16 bg-background border-b border-border">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-primary-foreground font-bold text-sm">
            C
          </div>
          <span className="text-lg font-semibold">Concierge Setup</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Secure setup
          </div>
          <Badge variant="secondary">Step {step} of {STEPS.length}</Badge>
        </div>
      </header>

      <div className="px-6 pt-4">
        <Progress value={progress} className="h-2" />
      </div>

      <div className="flex items-center justify-center gap-2 py-4">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const isActive = s.id === step;
          const isDone = s.id < step;
          return (
            <div
              key={s.id}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : isDone
                    ? "bg-success/10 text-success"
                    : "bg-muted text-muted-foreground",
              )}
            >
              {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{s.title}</span>
            </div>
          );
        })}
      </div>

      <div className="flex-1 flex items-start justify-center px-4 pb-8">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle>{STEPS[step - 1].title}</CardTitle>
            <CardDescription>{stepDescription(step)}</CardDescription>
          </CardHeader>
          <CardContent>
            {step === 1 && <Step1WhatsApp form={form} update={update} />}
            {step === 2 && <Step2Knowledge />}
            {step === 3 && <Step3Payment form={form} update={update} />}
            {step === 4 && <Step4Assistant form={form} update={update} />}
            {step === 5 && <Step5Review form={form} />}
          </CardContent>

          <div className="flex items-center justify-between px-6 pb-6">
            <Button
              variant="outline"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
            >
              <ChevronLeft className="h-4 w-4 mr-1" /> Back
            </Button>

            {step < STEPS.length ? (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
                Next <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={handleDeploy} disabled={!canNext || deploying} className="bg-mpesa hover:bg-mpesa/90">
                <Rocket className="h-4 w-4 mr-2" /> {deploying ? "Deploying..." : "Go Live"}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step Components
// ---------------------------------------------------------------------------

interface StepProps {
  form: OnboardingForm;
  update: <K extends keyof OnboardingForm>(key: K, value: OnboardingForm[K]) => void;
}

function Step1WhatsApp({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="bizName">Business Name *</Label>
        <Input id="bizName" placeholder="e.g., Sunrise Properties" value={form.businessName} onChange={(e) => update("businessName", e.target.value)} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="email">Admin Email *</Label>
          <Input id="email" type="email" placeholder="admin@example.co.ke" value={form.adminEmail} onChange={(e) => update("adminEmail", e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Admin Phone *</Label>
          <Input id="phone" placeholder="+254 712 345 678" value={form.adminPhone} onChange={(e) => update("adminPhone", e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Plan</Label>
        <Select value={form.plan} onValueChange={(v) => update("plan", v as PlanTier)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="starter">Starter (KES 1,900/mo)</SelectItem>
            <SelectItem value="growth">Growth (KES 4,900/mo)</SelectItem>
            <SelectItem value="business">Business (KES 9,900/mo)</SelectItem>
            <SelectItem value="enterprise">Enterprise (Custom)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Business Domain *</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DOMAIN_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => update("domain", opt.id)}
              className={cn(
                "text-left rounded-lg border p-3 transition-colors",
                form.domain === opt.id
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50",
              )}
            >
              <p className="text-sm font-medium">{opt.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
            </button>
          ))}
        </div>
      </div>
      <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 text-sm mt-4">
        <p className="font-medium text-primary mb-1">WhatsApp Business (optional)</p>
        <p className="text-muted-foreground text-xs mb-3">Connect your WhatsApp Business API so customers can reach your assistant.</p>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="waPhoneId">Phone Number ID</Label>
            <Input id="waPhoneId" placeholder="e.g., 123456789012345" value={form.whatsappPhoneNumberId} onChange={(e) => update("whatsappPhoneNumberId", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="waToken">API Token</Label>
            <Input id="waToken" type="password" placeholder="WhatsApp Cloud API token" value={form.whatsappApiToken} onChange={(e) => update("whatsappApiToken", e.target.value)} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Step2Knowledge() {
  return (
    <div className="space-y-4">
      <div className="bg-muted rounded-lg p-6 text-center">
        <BookOpen className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          After setup, you can upload PDFs, CSVs, text files, and build an FAQ
          from the <strong>Knowledge Base</strong> page.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Your assistant uses this knowledge to answer customer questions accurately.
        </p>
      </div>
    </div>
  );
}

function Step3Payment({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="bg-mpesa/5 border border-mpesa/20 rounded-lg p-4 text-sm">
        <p className="font-medium text-mpesa mb-1">M-Pesa Integration</p>
        <p className="text-muted-foreground text-xs">
          Connect your Safaricom Daraja API to collect payments via STK Push inside customer conversations.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="paybill">Paybill / Till Number</Label>
        <Input id="paybill" placeholder="e.g., 174379" value={form.mpesaPaybill} onChange={(e) => update("mpesaPaybill", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="passkey">Passkey</Label>
        <Input id="passkey" type="password" placeholder="Daraja API passkey" value={form.mpesaPasskey} onChange={(e) => update("mpesaPasskey", e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">You can skip this step and configure payments later in Settings.</p>
    </div>
  );
}

function Step4Assistant({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="assistantName">Assistant Name</Label>
          <Input id="assistantName" placeholder="e.g., Amani" value={form.assistantName} onChange={(e) => update("assistantName", e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Tone</Label>
          <Select value={form.tone} onValueChange={(v) => update("tone", v as OnboardingForm["tone"])}>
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
          <Select value={form.language} onValueChange={(v) => update("language", v as OnboardingForm["language"])}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="sw">Swahili</SelectItem>
              <SelectItem value="both">Both (English + Swahili)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="brandColor">Brand Color</Label>
          <div className="flex items-center gap-2">
            <Input id="brandColor" value={form.brandColor} onChange={(e) => update("brandColor", e.target.value)} className="flex-1" />
            <div className="h-10 w-10 rounded-md border border-border shrink-0" style={{ backgroundColor: form.brandColor }} />
          </div>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="welcome">Welcome Message</Label>
        <Input id="welcome" value={form.welcomeMessage} onChange={(e) => update("welcomeMessage", e.target.value)} />
      </div>
    </div>
  );
}

function Step5Review({ form }: { form: OnboardingForm }) {
  return (
    <div className="space-y-4">
      <div className="bg-muted rounded-lg p-4 space-y-2">
        <h4 className="text-sm font-medium">Setup Summary</h4>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <span className="text-muted-foreground">Business</span>
          <span className="font-medium">{form.businessName || "—"}</span>
          <span className="text-muted-foreground">Domain</span>
          <span className="font-medium">{DOMAIN_OPTIONS.find((d) => d.id === form.domain)?.label ?? form.domain}</span>
          <span className="text-muted-foreground">Plan</span>
          <span className="font-medium capitalize">{form.plan}</span>
          <span className="text-muted-foreground">Assistant</span>
          <span className="font-medium">{form.assistantName || "Default"}</span>
          <span className="text-muted-foreground">Tone</span>
          <span className="font-medium capitalize">{form.tone}</span>
          <span className="text-muted-foreground">Language</span>
          <span className="font-medium">{form.language === "both" ? "English + Swahili" : form.language === "sw" ? "Swahili" : "English"}</span>
          <span className="text-muted-foreground">WhatsApp</span>
          <span className="font-medium">{form.whatsappPhoneNumberId ? "Configured" : "Skipped"}</span>
          <span className="text-muted-foreground">M-Pesa</span>
          <span className="font-medium">{form.mpesaPaybill ? "Configured" : "Skipped"}</span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground text-center">
        You can update all settings after launch from the Settings page.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function validateStep(step: number, form: OnboardingForm): boolean {
  switch (step) {
    case 1:
      return form.businessName.length >= 2 && form.adminEmail.includes("@") && form.adminPhone.length >= 10 && !!form.domain;
    case 2:
      return true;
    case 3:
      return true;
    case 4:
      return true;
    case 5:
      return true;
    default:
      return false;
  }
}

function stepDescription(step: number): string {
  switch (step) {
    case 1: return "Set up your business and connect WhatsApp for customer messaging.";
    case 2: return "Your assistant learns from documents you upload after setup.";
    case 3: return "Connect M-Pesa for automated payment collection (optional).";
    case 4: return "Personalize how your assistant communicates.";
    case 5: return "Review your setup and go live.";
    default: return "";
  }
}
