import { Navigate, Outlet } from "react-router-dom";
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
        labels={{
          chatInputPlaceholder: "Ask Kynes AI for insights, actions, or help...",
          welcomeMessageText: "Hi, I am Kynes AI. I can analyze payments, subscribers, and agent health.",
          chatDisclaimerText: "AI suggestions are advisory. Review before executing payments or changes.",
          modalHeaderTitle: "Kynes AI",
          chatToggleOpenLabel: "Open Kynes AI",
          chatToggleCloseLabel: "Close Kynes AI",
          assistantMessageToolbarCopyMessageLabel: "Copy response",
          assistantMessageToolbarThumbsUpLabel: "Helpful",
          assistantMessageToolbarThumbsDownLabel: "Not helpful",
        }}
      />
    </div>
  );
}

/** Root application shell — CopilotKit provider wraps everything */
export function Shell() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <CopilotKit
      runtimeUrl="/api/copilotkit"
      useSingleEndpoint
      publicApiKey={import.meta.env.VITE_COPILOTKIT_PUBLIC_API_KEY || undefined}
      publicLicenseKey={
        import.meta.env.VITE_COPILOTKIT_PUBLIC_LICENSE_KEY || undefined
      }
      properties={{ authorization: token ?? "" }}
      showDevConsole={import.meta.env.DEV}
      enableInspector={import.meta.env.DEV}
      onError={(event) => {
        console.warn("[CopilotKit]", event.context, event.error);
      }}
    >
      <ShellContent />
    </CopilotKit>
  );
}
