import { Routes, Route, Navigate } from "react-router-dom";
import { Shell } from "@/components/layout/Shell";
import { lazy, Suspense } from "react";

// ---------------------------------------------------------------------------
// Lazy-loaded pages — code-split for performance
// ---------------------------------------------------------------------------

const Dashboard = lazy(() => import("@/pages/Dashboard"));
const AgentBuilder = lazy(() => import("@/pages/AgentBuilder"));
const Subscribers = lazy(() => import("@/pages/Subscribers"));
const Payments = lazy(() => import("@/pages/Payments"));
const Analytics = lazy(() => import("@/pages/Analytics"));
const Channels = lazy(() => import("@/pages/Channels"));
const Team = lazy(() => import("@/pages/Team"));
const Billing = lazy(() => import("@/pages/Billing"));
const Settings = lazy(() => import("@/pages/Settings"));
const Marketplace = lazy(() => import("@/pages/Marketplace"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const Login = lazy(() => import("@/pages/Login"));

// ---------------------------------------------------------------------------
// Loading fallback
// ---------------------------------------------------------------------------

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// App Router
// ---------------------------------------------------------------------------

export function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/onboarding" element={<Onboarding />} />

        {/* Authenticated shell */}
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/agents" element={<AgentBuilder />} />
          <Route path="/subscribers" element={<Subscribers />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/channels" element={<Channels />} />
          <Route path="/team" element={<Team />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/marketplace" element={<Marketplace />} />
        </Route>

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
