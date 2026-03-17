// =============================================================================
// A2A Protocol Types (Google/LF A2A spec — simplified for MVP)
// =============================================================================

export interface A2ATaskRequest {
  jsonrpc: "2.0";
  method: "tasks/send";
  id: string;
  params: {
    id: string;
    message: {
      role: "user";
      parts: A2APart[];
    };
    metadata?: Record<string, unknown>;
  };
}

export interface A2ATaskResponse {
  jsonrpc: "2.0";
  id: string;
  result?: {
    id: string;
    status: {
      state: "completed" | "failed" | "input-required";
      message?: { role: "agent"; parts: A2APart[] };
    };
    artifacts?: A2AArtifact[];
  };
  error?: { code: number; message: string };
}

export interface A2APart {
  type: "text";
  text: string;
}

export interface A2AArtifact {
  name: string;
  parts: A2APart[];
}

export interface A2AAgentCard {
  name: string;
  description: string;
  url: string;
  version: string;
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
  };
  skills: Array<{
    id: string;
    name: string;
    description: string;
  }>;
}
