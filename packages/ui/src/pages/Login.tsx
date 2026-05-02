import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MessageSquare, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/components/ui/toast";
import { api } from "@/api/client";
import type { PlanTier, DomainType } from "@/lib/types";

export default function Login() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const setUser = useAuthStore((s) => s.setUser);
  const setTenant = useAuthStore((s) => s.setTenant);
  const [email, setEmail] = useState("admin@savannahotel.test");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  // Redirect already-authenticated users to dashboard
  useEffect(() => {
    if (token) navigate("/dashboard", { replace: true });
  }, [token, navigate]);

  const handleLogin = async () => {
    setLoading(true);
    setError("");
    try {
      // Platform owner — system-level access, no tenant context needed
      const isSysAdmin = email === "admin@concierge.co";
      const role = isSysAdmin ? "platform_admin" : "owner";
      setUser({ email, name: email.split("@")[0], role }, "dev-token");

      if (isSysAdmin) {
        navigate("/dashboard");
        return;
      }

      const { tenants } = await api.listTenants();
      const raw = tenants as unknown as Array<Record<string, unknown>>;
      const match = raw.find(
        (t) => (t.admin_email === email || t.adminEmail === email) && t.domain_id === "hotel",
      );

      if (!match) {
        navigate("/onboarding");
        return;
      }

      setTenant({
        id: String(match.id),
        name: String(match.name),
        plan: (match.plan ?? "starter") as PlanTier,
        domain: (match.domain_id ?? match.domain) as DomainType | undefined,
        status: (match.status ?? "active") as "active" | "onboarding" | "suspended",
        adminEmail: String(match.adminEmail ?? match.admin_email ?? ""),
        adminPhone: String(match.adminPhone ?? match.admin_phone ?? ""),
        createdAt: String(match.createdAt ?? match.created_at ?? ""),
      });
      navigate("/dashboard");
    } catch (err) {
      console.error("Login failed", err);
      setError("We couldn't load your account. Please check your connection and try again.");
      toast("error", "Connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-muted flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary text-primary-foreground">
              <MessageSquare className="h-8 w-8" />
            </div>
          </div>
          <CardTitle className="text-2xl">Concierge AI</CardTitle>
          <CardDescription>Smart Hotel Assistant for East African SMEs</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@business.co.ke"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && email.includes("@") && handleLogin()}
            />
          </div>
          {error && <p className="text-xs text-center text-destructive">{error}</p>}
          <Button
            className="w-full"
            onClick={handleLogin}
            disabled={!email.includes("@") || loading}
          >
            {loading ? (
              "Loading..."
            ) : (
              <>
                Continue <ArrowRight className="h-4 w-4 ml-2" />
              </>
            )}
          </Button>
          <p className="text-xs text-center text-muted-foreground">
            Enter your hotel admin email to access the dashboard
          </p>
          <div className="rounded-lg bg-muted/50 border border-border p-3 mt-2">
            <p className="text-[10px] text-muted-foreground/70 font-medium mb-1">
              Demo credentials:
            </p>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setEmail("admin@savannahotel.test")}
                className="text-[11px] text-primary hover:underline font-mono text-left"
              >
                admin@savannahotel.test <span className="text-muted-foreground">(Hotel Owner)</span>
              </button>
              <button
                type="button"
                onClick={() => setEmail("admin@concierge.co")}
                className="text-[11px] text-primary hover:underline font-mono text-left"
              >
                admin@concierge.co <span className="text-muted-foreground">(Platform Owner)</span>
              </button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
