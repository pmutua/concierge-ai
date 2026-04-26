import { create } from "zustand";
import type {
  DashboardStats,
  Customer,
  Transaction,
  ChannelConfig,
  Analytics,
  Conversation,
  KBDocument,
  FAQEntry,
} from "@/lib/types";

interface TenantState {
  stats: DashboardStats | null;
  customers: Customer[];
  transactions: Transaction[];
  channels: ChannelConfig[];
  analytics: Analytics | null;
  conversations: Conversation[];
  kbDocuments: KBDocument[];
  faqEntries: FAQEntry[];
  /** Actions */
  setStats: (stats: DashboardStats) => void;
  setCustomers: (c: Customer[]) => void;
  setTransactions: (t: Transaction[]) => void;
  setChannels: (c: ChannelConfig[]) => void;
  setAnalytics: (a: Analytics) => void;
  setConversations: (c: Conversation[]) => void;
  setKBDocuments: (d: KBDocument[]) => void;
  setFAQEntries: (f: FAQEntry[]) => void;
}

export const useTenantStore = create<TenantState>((set) => ({
  stats: null,
  customers: [],
  transactions: [],
  channels: [],
  analytics: null,
  conversations: [],
  kbDocuments: [],
  faqEntries: [],

  setStats: (stats) => set({ stats }),
  setCustomers: (customers) => set({ customers }),
  setTransactions: (transactions) => set({ transactions }),
  setChannels: (channels) => set({ channels }),
  setAnalytics: (analytics) => set({ analytics }),
  setConversations: (conversations) => set({ conversations }),
  setKBDocuments: (kbDocuments) => set({ kbDocuments }),
  setFAQEntries: (faqEntries) => set({ faqEntries }),
}));
