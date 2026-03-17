import { CreditCard, Receipt, ArrowUpRight, Check } from "lucide-react";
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
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { formatKES, cn } from "@/lib/utils";
import type { PlanTier } from "@/lib/types";

const plans: Array<{
  tier: PlanTier;
  price: number;
  credits: number;
  features: string[];
}> = [
  {
    tier: "starter",
    price: 0,
    credits: 500,
    features: ["1 domain", "100 subscribers", "WhatsApp only", "Email support"],
  },
  {
    tier: "growth",
    price: 4999,
    credits: 5000,
    features: ["1 domain", "1,000 subscribers", "WhatsApp + USSD", "Priority support", "Basic analytics"],
  },
  {
    tier: "professional",
    price: 14999,
    credits: 25000,
    features: ["2 domains", "10,000 subscribers", "All channels", "Dedicated support", "Advanced analytics", "Custom agents"],
  },
  {
    tier: "enterprise",
    price: 0,
    credits: 0,
    features: ["Unlimited domains", "Unlimited subscribers", "All channels", "SLA", "Custom integrations", "On-premise option"],
  },
];

/**
 * Billing page — plan management, upgrade options, usage summary.
 * Implements P6 (Cost-Aware Operations) through visible credit limits per plan.
 */
export default function Billing() {
  const tenant = useAuthStore((s) => s.tenant);
  const stats = useTenantStore((s) => s.stats);
  const currentPlan = tenant?.plan ?? "starter";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold">Billing & Plans</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your subscription and view usage
        </p>
      </div>

      {/* Current usage */}
      {stats && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="h-4 w-4 text-muted-foreground" />
              Current Usage
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">AI Credits Used</span>
              <span className="font-medium">
                {stats.creditUsed.toLocaleString()} / {stats.creditLimit.toLocaleString()}
              </span>
            </div>
            <Progress
              value={stats.creditLimit > 0 ? (stats.creditUsed / stats.creditLimit) * 100 : 0}
              className="h-2"
            />
            <p className="text-xs text-muted-foreground">
              {Math.max(stats.creditLimit - stats.creditUsed, 0).toLocaleString()} credits remaining this billing cycle
            </p>
          </CardContent>
        </Card>
      )}

      {/* Plan cards */}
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
                      : "Free"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-medium mb-3">
                  {plan.credits > 0 ? `${plan.credits.toLocaleString()} credits/mo` : "Custom limits"}
                </p>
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
                  <Button variant="outline" className="w-full">
                    Contact Sales
                  </Button>
                ) : (
                  <Button className="w-full">
                    <ArrowUpRight className="h-4 w-4 mr-1" />
                    Upgrade
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
