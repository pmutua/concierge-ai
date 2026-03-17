import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuthStore } from "@/stores/auth";

/**
 * Login page — authentication entry point.
 * In production, this redirects to Cloudflare Access SSO.
 * For development, allows direct login with email.
 */
export default function Login() {
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const setTenant = useAuthStore((s) => s.setTenant);
  const [email, setEmail] = useState("");

  const handleLogin = () => {
    // Dev mode: simulate authentication
    setUser(
      { email, name: email.split("@")[0], role: "owner" },
      "dev-token",
    );
    // Load tenant — in production this comes from CF Access JWT claims
    setTenant({
      id: "ten_demo",
      name: "Demo SME",
      plan: "growth",
      status: "active",
      domainId: "real-estate",
      adminEmail: email,
      adminPhone: "+254712345678",
      createdAt: new Date().toISOString(),
    });
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen bg-muted flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary text-primary-foreground">
              <Bot className="h-8 w-8" />
            </div>
          </div>
          <CardTitle className="text-2xl">Kynes MAP</CardTitle>
          <CardDescription>
            Multi-Agent Platform for East African SMEs
          </CardDescription>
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
          <Button
            className="w-full"
            onClick={handleLogin}
            disabled={!email.includes("@")}
          >
            Continue <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
          <p className="text-xs text-center text-muted-foreground">
            In production, this uses Cloudflare Access SSO
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
