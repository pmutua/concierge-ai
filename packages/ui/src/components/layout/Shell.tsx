import { useEffect } from "react";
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

  useEffect(() => {
    if (!tenant?.id) return;
    api.getTenant(tenant.id).catch(() => {
      logout();
      navigate("/login", { replace: true });
    });
  }, [tenant?.id, logout, navigate]);

  if (!user) {
    return <Navigate to="/login" replace />;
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
