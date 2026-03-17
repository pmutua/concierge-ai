import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Globe,
  CreditCard,
  MessageSquare,
  Palette,
  ChevronRight,
  ChevronLeft,
  Check,
  Rocket,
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
import type { DomainId, PlanTier } from "@/lib/types";
import { api } from "@/api/client";

// ---------------------------------------------------------------------------
// Step definitions
// ---------------------------------------------------------------------------

const STEPS = [
  { id: 1, title: "Business Basics", icon: Building2 },
  { id: 2, title: "Domain Selection", icon: Globe },
  { id: 3, title: "Payment Setup", icon: CreditCard },
  { id: 4, title: "Channel Config", icon: MessageSquare },
  { id: 5, title: "Branding & Review", icon: Palette },
] as const;

const DOMAINS: Array<{ id: DomainId; name: string; description: string }> = [
  { id: "real-estate", name: "Real Estate", description: "Property management, rent collection, tenant onboarding" },
  { id: "hospitality", name: "Hospitality", description: "Hotel bookings, guest services, POS" },
  { id: "healthcare", name: "Healthcare", description: "Patient management, appointments, billing" },
  { id: "finance", name: "Finance/SACCO", description: "Loan management, savings, member services" },
  { id: "retail", name: "Retail", description: "Inventory, orders, customer engagement" },
  { id: "education", name: "Education", description: "Student management, fees, communication" },
  { id: "logistics", name: "Logistics", description: "Fleet management, delivery tracking" },
  { id: "agriculture", name: "Agriculture", description: "Farm management, market prices, inputs" },
  { id: "professional-services", name: "Professional Services", description: "Consultancy, appointments, invoicing" },
  { id: "beauty-wellness", name: "Beauty & Wellness", description: "Salon bookings, memberships" },
];

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface OnboardingForm {
  // Step 1: Business
  businessName: string;
  adminEmail: string;
  adminPhone: string;
  plan: PlanTier;
  // Step 2: Domain
  domainId: DomainId | "";
  // Step 3: Payment
  mpesaPaybill: string;
  mpesaPasskey: string;
  // Step 4: Channel
  whatsappPhoneNumberId: string;
  whatsappApiToken: string;
  // Step 5: Branding
  brandColor: string;
  welcomeMessage: string;
}

const initialForm: OnboardingForm = {
  businessName: "",
  adminEmail: "",
  adminPhone: "",
  plan: "starter",
  domainId: "",
  mpesaPaybill: "",
  mpesaPasskey: "",
  whatsappPhoneNumberId: "",
  whatsappApiToken: "",
  brandColor: "#2563EB",
  welcomeMessage: "Welcome! How can I help you today?",
};

/**
 * 5-Step Onboarding Wizard — guides SMEs through setup in <15 minutes.
 * Implements P5 (Capability Discovery) and P8 (East African Context-First).
 */
export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<OnboardingForm>(initialForm);

  const update = <K extends keyof OnboardingForm>(key: K, value: OnboardingForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const progress = (step / STEPS.length) * 100;
  const canNext = validateStep(step, form);

  const handleDeploy = async () => {
    try {
      await api.createTenant(form);
      navigate("/dashboard");
    } catch (err) {
      console.error("Onboarding failed", err);
    }
  };

  return (
    <div className="min-h-screen bg-muted flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 h-16 bg-background border-b border-border">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-primary-foreground font-bold text-sm">
            K
          </div>
          <span className="text-lg font-semibold">Kynes MAP Setup</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Secure setup
          </div>
          <Badge variant="secondary">Step {step} of {STEPS.length}</Badge>
        </div>
      </header>

      {/* Progress */}
      <div className="px-6 pt-4">
        <Progress value={progress} className="h-2" />
      </div>

      {/* Step indicators */}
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

      {/* Step content */}
      <div className="flex-1 flex items-start justify-center px-4 pb-8">
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle>{STEPS[step - 1].title}</CardTitle>
            <CardDescription>
              {stepDescription(step)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {step === 1 && <Step1Business form={form} update={update} />}
            {step === 2 && <Step2Domain form={form} update={update} />}
            {step === 3 && <Step3Payment form={form} update={update} />}
            {step === 4 && <Step4Channel form={form} update={update} />}
            {step === 5 && <Step5Review form={form} update={update} />}
          </CardContent>

          {/* Navigation */}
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
              <Button onClick={handleDeploy} disabled={!canNext} className="bg-mpesa hover:bg-mpesa/90">
                <Rocket className="h-4 w-4 mr-2" /> Deploy Agent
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

function Step1Business({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="bizName">Business Name *</Label>
        <Input
          id="bizName"
          placeholder="e.g., Sunrise Properties"
          value={form.businessName}
          onChange={(e) => update("businessName", e.target.value)}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="email">Admin Email *</Label>
          <Input
            id="email"
            type="email"
            placeholder="admin@example.co.ke"
            value={form.adminEmail}
            onChange={(e) => update("adminEmail", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Admin Phone *</Label>
          <Input
            id="phone"
            placeholder="+254 712 345 678"
            value={form.adminPhone}
            onChange={(e) => update("adminPhone", e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Plan</Label>
        <Select value={form.plan} onValueChange={(v) => update("plan", v as PlanTier)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="starter">Starter (Free)</SelectItem>
            <SelectItem value="growth">Growth (KES 4,999/mo)</SelectItem>
            <SelectItem value="professional">Professional (KES 14,999/mo)</SelectItem>
            <SelectItem value="enterprise">Enterprise (Custom)</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function Step2Domain({ form, update }: StepProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {DOMAINS.map((d) => (
        <button
          key={d.id}
          type="button"
          onClick={() => update("domainId", d.id)}
          className={cn(
            "text-left rounded-lg border p-4 transition-all hover:shadow-md",
            form.domainId === d.id
              ? "border-primary bg-primary/5 ring-2 ring-primary"
              : "border-border hover:border-primary/50",
          )}
        >
          <p className="font-medium text-sm">{d.name}</p>
          <p className="text-xs text-muted-foreground mt-1">{d.description}</p>
        </button>
      ))}
    </div>
  );
}

function Step3Payment({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="bg-mpesa/5 border border-mpesa/20 rounded-lg p-4 text-sm">
        <p className="font-medium text-mpesa mb-1">M-Pesa Integration</p>
        <p className="text-muted-foreground text-xs">
          Connect your Safaricom Daraja API credentials. Payments are processed
          securely through LangoPay — your credentials are never stored in plain text.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="paybill">Paybill / Till Number</Label>
        <Input
          id="paybill"
          placeholder="e.g., 174379"
          value={form.mpesaPaybill}
          onChange={(e) => update("mpesaPaybill", e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="passkey">Passkey</Label>
        <Input
          id="passkey"
          type="password"
          placeholder="Daraja API passkey"
          value={form.mpesaPasskey}
          onChange={(e) => update("mpesaPasskey", e.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        You can skip this step and configure payments later in Settings.
      </p>
    </div>
  );
}

function Step4Channel({ form, update }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 text-sm">
        <p className="font-medium text-primary mb-1">WhatsApp Business</p>
        <p className="text-muted-foreground text-xs">
          Connect your WhatsApp Business API. Your subscribers will interact with
          your AI agent through this channel.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="waPhoneId">Phone Number ID</Label>
        <Input
          id="waPhoneId"
          placeholder="e.g., 123456789012345"
          value={form.whatsappPhoneNumberId}
          onChange={(e) => update("whatsappPhoneNumberId", e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="waToken">API Token</Label>
        <Input
          id="waToken"
          type="password"
          placeholder="WhatsApp Cloud API token"
          value={form.whatsappApiToken}
          onChange={(e) => update("whatsappApiToken", e.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Additional channels (Telegram, USSD, Web) can be added after setup.
      </p>
    </div>
  );
}

function Step5Review({ form, update }: StepProps) {
  return (
    <div className="space-y-6">
      {/* Branding */}
      <div className="space-y-4">
        <h4 className="text-sm font-medium">Agent Branding</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="brandColor">Brand Color</Label>
            <div className="flex items-center gap-2">
              <Input
                id="brandColor"
                value={form.brandColor}
                onChange={(e) => update("brandColor", e.target.value)}
                className="flex-1"
              />
              <div
                className="h-10 w-10 rounded-md border border-border"
                style={{ backgroundColor: form.brandColor }}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="welcome">Welcome Message</Label>
            <Input
              id="welcome"
              value={form.welcomeMessage}
              onChange={(e) => update("welcomeMessage", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="bg-muted rounded-lg p-4 space-y-2">
        <h4 className="text-sm font-medium">Setup Summary</h4>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <span className="text-muted-foreground">Business</span>
          <span className="font-medium">{form.businessName || "—"}</span>
          <span className="text-muted-foreground">Domain</span>
          <span className="font-medium capitalize">{(form.domainId || "—").replace("-", " ")}</span>
          <span className="text-muted-foreground">Plan</span>
          <span className="font-medium capitalize">{form.plan}</span>
          <span className="text-muted-foreground">WhatsApp</span>
          <span className="font-medium">{form.whatsappPhoneNumberId ? "Configured" : "Skipped"}</span>
          <span className="text-muted-foreground">M-Pesa</span>
          <span className="font-medium">{form.mpesaPaybill ? "Configured" : "Skipped"}</span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function validateStep(step: number, form: OnboardingForm): boolean {
  switch (step) {
    case 1:
      return form.businessName.length >= 2 && form.adminEmail.includes("@") && form.adminPhone.length >= 10;
    case 2:
      return form.domainId !== "";
    case 3:
      return true; // Optional
    case 4:
      return true; // Optional
    case 5:
      return true;
    default:
      return false;
  }
}

function stepDescription(step: number): string {
  switch (step) {
    case 1: return "Tell us about your business so we can personalize your agent.";
    case 2: return "Pick the domain that best matches your operations.";
    case 3: return "Connect M-Pesa for automated payment collection (optional).";
    case 4: return "Connect your messaging channel to reach customers (optional).";
    case 5: return "Customize your agent brand and review everything before launch.";
    default: return "";
  }
}
