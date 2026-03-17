import { create } from "zustand";
import type {
  AgentStatus,
  SubAgent,
  ActivityEvent,
  Workflow,
} from "@/lib/types";

interface AgentState {
  /** Agent health summaries */
  agents: AgentStatus[];
  /** Sub-agent configurations for current domain */
  subAgents: SubAgent[];
  /** Real-time activity stream events */
  activityStream: ActivityEvent[];
  /** Active workflows */
  workflows: Workflow[];
  /** Loading indicators */
  loadingAgents: boolean;
  loadingActivity: boolean;
  /** Actions */
  setAgents: (agents: AgentStatus[]) => void;
  setSubAgents: (subAgents: SubAgent[]) => void;
  appendActivity: (events: ActivityEvent[]) => void;
  prependActivity: (event: ActivityEvent) => void;
  setWorkflows: (workflows: Workflow[]) => void;
  setLoading: (key: "agents" | "activity", value: boolean) => void;
}

const MAX_STREAM_SIZE = 200;

export const useAgentStore = create<AgentState>((set) => ({
  agents: [],
  subAgents: [],
  activityStream: [],
  workflows: [],
  loadingAgents: false,
  loadingActivity: false,

  setAgents: (agents) => set({ agents }),

  setSubAgents: (subAgents) => set({ subAgents }),

  appendActivity: (events) =>
    set((s) => ({
      activityStream: [...s.activityStream, ...events].slice(-MAX_STREAM_SIZE),
    })),

  prependActivity: (event) =>
    set((s) => ({
      activityStream: [event, ...s.activityStream].slice(0, MAX_STREAM_SIZE),
    })),

  setWorkflows: (workflows) => set({ workflows }),

  setLoading: (key, value) =>
    set(
      key === "agents"
        ? { loadingAgents: value }
        : { loadingActivity: value },
    ),
}));
