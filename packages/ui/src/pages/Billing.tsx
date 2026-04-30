import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useAuthStore } from "@/stores/auth";
import { formatKES, cn } from "@/lib/utils";
import { api } from "@/api/client";
import { useToast } from "@/components/ui/toast";
import type { PlanTier } from "@/lib/types";

const plans: Array<{
  tier: PlanTier;
  price: number;
  features: string[];
}> = [
  {
    tier: "starter",
    price: 1900,
    features: ["1 channel (WhatsApp)", "100 customers", "500 messages/mo", "Basic analytics"],
  },
  {
    tier: "growth",
    price: 4900,
    features: ["3 channels", "1,000 customers", "5,000 messages/mo", "Knowledge base", "Payment reminders"],
  },
  {
    tier: "business",
    price: 9900,
    features: ["All channels", "Unlimited customers", "Unlimited messages", "Advanced analytics", "Priority support", "Human escalation"],
  },
  {
    tier: "enterprise",
    price: 0,
    features: ["Everything in Business", "Custom integrations", "SLA guarantee", "Dedicated support", "On-premise option"],
  },
];

export default function Billing() {
  const tenant = useAuthStore((s) => s.tenant);
  const setTenant = useAuthStore((s) => s.setTenant);
  const currentPlan = tenant?.plan ?? "starter";
  const [upgradingTier, setUpgradingTier] = useState<string | null>(null);
  const [confirmTier, setConfirmTier] = useState<PlanTier | null>(null);
  const { toast } = useToast();

  const handleUpgrade = async (tier: PlanTier) => {
    if (!tenant) return;
    setConfirmTier(null);
    setUpgradingTier(tier);
    try {
      // Initialize Paystack transaction via backend
      const { accessCode, authorizationUrl, reference } = await api.initializeBilling(tenant.id, tier);

      // Try Paystack inline popup, fall back to redirect
      try {
        const PaystackPop = (await import("@paystack/inline-js")).default;
        const popup = new PaystackPop();
        popup.resumeTransaction(accessCode, {
          onSuccess: async () => {
            try {
              const verified = await api.verifyBilling(tenant.id, reference);
              if (verified.status === "success" && verified.plan) {
                setTenant({ ...tenant, plan: verified.plan as PlanTier });
                toast("success", `Payment verified! Upgraded to ${verified.plan}`);
              } else {
                toast("error", "Payment pending verification — check back shortly");
              }
            } catch {
              toast("error", "Could not verify payment — contact support");
            } finally {
              setUpgradingTier(null);
            }
          },
          onCancel: () => {
            toast("error", "Payment cancelled");
            setUpgradingTier(null);
          },
        });
      } catch {
        // If popup fails (e.g. blocked), redirect
        window.location.href = authorizationUrl;
      }
    } catch (e) {
      console.error("Billing initialization failed", e);
      toast("error", "Payment initialization failed. Please try again.");
      setUpgradingTier(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Billing & Plans</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your subscription
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {plans.map((plan) => {
          const isCurrent = plan.tier === currentPlan;
          return (
            <Card key={plan.tier} className={cn(isCurrent && "ring-2 ring-primary")}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg capitalize">{plan.tier}</CardTitle>
                  {isCurrent && <Badge>Current</Badge>}
                </div>
                <CardDescription>
                  {plan.price > 0
                    ? `${formatKES(plan.price)}/mo`
                    : plan.tier === "enterprise"
                      ? "Custom pricing"
                      : `${formatKES(plan.price)}/mo`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Separator className="mb-3" />
                <ul className="space-y-2">
                  {plan.features.map((f) => (
                    <li key={f} className="text-sm flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-success shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                {isCurrent ? (
                  <Button variant="outline" className="w-full" disabled>
                    Current Plan
                  </Button>
                ) : plan.tier === "enterprise" ? (
                  <Button variant="outline" className="w-full" asChild>
                    <a href="mailto:sales@concierge-ai.co?subject=Enterprise%20Plan%20Inquiry">
                      Contact Sales
                    </a>
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() => setConfirmTier(plan.tier)}
                    disabled={upgradingTier === plan.tier}
                  >
                    <ArrowUpRight className="h-4 w-4 mr-1" />
                    {upgradingTier === plan.tier ? "Upgrading..." : "Upgrade"}
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {/* Upgrade confirmation dialog */}
      {confirmTier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setConfirmTier(null)}>
          <div className="bg-card border border-border rounded-lg p-6 max-w-sm w-full mx-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-2">Confirm Plan Upgrade</h3>
            <p className="text-sm text-muted-foreground mb-1">
              You're upgrading to the <span className="font-medium capitalize text-foreground">{confirmTier}</span> plan.
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              {plans.find((p) => p.tier === confirmTier)?.price
                ? `You'll be billed ${formatKES(plans.find((p) => p.tier === confirmTier)!.price)}/mo.`
                : "Our team will contact you with pricing."}
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => setConfirmTier(null)}>Cancel</Button>
              <Button size="sm" onClick={() => handleUpgrade(confirmTier)}>
                <ArrowUpRight className="h-4 w-4 mr-1" /> Confirm Upgrade
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
