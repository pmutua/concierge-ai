import { useEffect, useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useAuthStore } from "@/stores/auth";
import { AdminChatWidget } from "@/components/chat/AdminChatWidget";
import { api } from "@/api/client";

/** Root application shell */
export function Shell() {
  const user = useAuthStore((s) => s.user);
  const tenant = useAuthStore((s) => s.tenant);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [validating, setValidating] = useState(true);

  useEffect(() => {
    if (!tenant?.id) { setValidating(false); return; }
    api.getTenant(tenant.id)
      .then(() => setValidating(false))
      .catch(() => {
        logout();
        navigate("/login", { replace: true });
      });
  }, [tenant?.id, logout, navigate]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (validating) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-col flex-1 overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
      <AdminChatWidget />
    </div>
  );
}
