"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  ScrollText,
  Activity,
  Settings,
  Bot,
  Cpu,
  AlertTriangle,
  Shield,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tenants", label: "Tenants", icon: Building2 },
  { href: "/agent-performance", label: "Agent Performance", icon: Bot },
  { href: "/ai-calls", label: "AI Calls", icon: Cpu },
  { href: "/errors", label: "Errors", icon: AlertTriangle },
  { href: "/compliance", label: "KDPA Compliance", icon: Shield },
  { href: "/audit", label: "Audit Log", icon: ScrollText },
  { href: "/health", label: "System Health", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-screen w-60 flex-col border-r border-border bg-white">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white text-sm font-bold">
          K
        </div>
        <div>
          <div className="text-sm font-semibold">Concierge Platform</div>
          <div className="text-xs text-muted">Admin Console</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {nav.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-accent/10 text-accent font-medium"
                  : "text-muted hover:bg-surface hover:text-primary",
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-muted">Platform Owner</div>
            <div className="text-sm font-medium truncate">admin@concierge.co</div>
          </div>
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                localStorage.removeItem("admin_token");
                window.location.href = "https://concierge-ai-web.netlify.app/login";
              }
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-primary transition-colors"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
