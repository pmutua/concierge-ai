import { Outlet } from "react-router-dom";
import { CopilotKit, CopilotSidebar } from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useAuthStore } from "@/stores/auth";
import { useGlobalFrontendTools } from "@/hooks/use-copilot-tools";
import { useCopilotToolRenderers } from "@/hooks/use-copilot-renderers";
import { useCopilotInterrupts } from "@/hooks/use-copilot-interrupts";
import { useCopilotAgentState } from "@/hooks/use-copilot-agent-state";

/** Inner shell — registers CopilotKit hooks (must be inside CopilotKit provider) */
function ShellContent() {
  useGlobalFrontendTools();
  useCopilotToolRenderers();
  useCopilotInterrupts();
  useCopilotAgentState();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-col flex-1 overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
      <CopilotSidebar
        defaultOpen={false}
        header={{ title: "Kynes AI" }}
        labels={{ chatInputPlaceholder: "Ask your agent anything..." }}
      />
    </div>
  );
}

/** Root application shell — CopilotKit provider wraps everything */
export function Shell() {
  const token = useAuthStore((s) => s.token);

  return (
    <CopilotKit
      runtimeUrl="/api/copilotkit"
      publicApiKey={import.meta.env.VITE_COPILOTKIT_PUBLIC_API_KEY || undefined}
      publicLicenseKey={
        import.meta.env.VITE_COPILOTKIT_PUBLIC_LICENSE_KEY || undefined
      }
      properties={{ authorization: token ?? "" }}
    >
      <ShellContent />
    </CopilotKit>
  );
}
