import { create } from "zustand";
import type { Tenant, UserRole } from "@/lib/types";

interface AuthState {
  /** Currently signed-in user */
  user: { email: string; name: string; role: UserRole } | null;
  /** JWT from Cloudflare Access / auth provider */
  token: string | null;
  /** Active tenant context — set during login / tenant switch */
  tenant: Tenant | null;
  /** Loading flag */
  loading: boolean;
  /** Actions */
  setUser: (user: AuthState["user"], token: string) => void;
  setTenant: (tenant: Tenant) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  tenant: null,
  loading: false,

  setUser: (user, token) => set({ user, token }),

  setTenant: (tenant) => set({ tenant }),

  logout: () => set({ user: null, token: null, tenant: null }),
}));
