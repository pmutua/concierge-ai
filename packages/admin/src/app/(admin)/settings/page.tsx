"use client";

import { Card } from "@/components/ui";

export default function SettingsPage() {
  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Platform Settings</h1>
      <Card>
        <div className="text-sm text-muted">
          Platform-level settings (CORS origins, default plans, feature flags)
          will be configured here.
        </div>
      </Card>
    </div>
  );
}
