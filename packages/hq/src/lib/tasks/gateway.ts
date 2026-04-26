// Stub: Task gateway (original module removed)

export type GatewayTaskRecord = {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "done" | "blocked" | "review";
  description?: string;
  source?: string;
  sourceEventId?: string;
  assignedAgentId?: string;
  createdAt: string;
  updatedAt: string;
  playbookJobId?: string;
  runId?: string;
  channel?: string;
  externalThreadId?: string;
  assignee?: string;
};

/** Always returns empty — task gateway is not connected. */
export async function listGatewayTasks(): Promise<GatewayTaskRecord[]> {
  return [];
}

/** Check if an error is an unsupported-gateway error. */
export function isUnsupportedTaskGatewayError(_error: unknown): boolean {
  return true;
}
