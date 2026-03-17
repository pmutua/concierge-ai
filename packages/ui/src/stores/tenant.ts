import { create } from "zustand";
import type {
  DashboardStats,
  Subscriber,
  Transaction,
  ChannelConfig,
  DomainAnalytics,
} from "@/lib/types";

interface TenantState {
  /** Dashboard aggregate numbers */
  stats: DashboardStats | null;
  /** Subscriber list */
  subscribers: Subscriber[];
  /** Transaction list */
  transactions: Transaction[];
  /** Channel configs */
  channels: ChannelConfig[];
  /** Domain analytics */
  analytics: DomainAnalytics | null;
  /** Loading flags */
  loadingStats: boolean;
  loadingSubscribers: boolean;
  loadingTransactions: boolean;
  /** Actions */
  setStats: (stats: DashboardStats) => void;
  setSubscribers: (s: Subscriber[]) => void;
  setTransactions: (t: Transaction[]) => void;
  setChannels: (c: ChannelConfig[]) => void;
  setAnalytics: (a: DomainAnalytics) => void;
  setLoading: (key: "stats" | "subscribers" | "transactions", v: boolean) => void;
}

export const useTenantStore = create<TenantState>((set) => ({
  stats: null,
  subscribers: [],
  transactions: [],
  channels: [],
  analytics: null,
  loadingStats: false,
  loadingSubscribers: false,
  loadingTransactions: false,

  setStats: (stats) => set({ stats }),
  setSubscribers: (subscribers) => set({ subscribers }),
  setTransactions: (transactions) => set({ transactions }),
  setChannels: (channels) => set({ channels }),
  setAnalytics: (analytics) => set({ analytics }),

  setLoading: (key, v) => {
    if (key === "stats") set({ loadingStats: v });
    else if (key === "subscribers") set({ loadingSubscribers: v });
    else set({ loadingTransactions: v });
  },
}));
