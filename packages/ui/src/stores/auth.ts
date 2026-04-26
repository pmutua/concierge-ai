import { create } from "zustand";
import type { Tenant, UserRole } from "@/lib/types";

// ---------------------------------------------------------------------------
// Local-storage keys
// ---------------------------------------------------------------------------
const LS_USER = "kynes:user";
const LS_TOKEN = "kynes:token";
const LS_TENANT = "kynes:tenant";

function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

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
  user: loadJSON<AuthState["user"]>(LS_USER),
  token: localStorage.getItem(LS_TOKEN),
  tenant: loadJSON<Tenant>(LS_TENANT),
  loading: false,

  setUser: (user, token) => {
    localStorage.setItem(LS_USER, JSON.stringify(user));
    localStorage.setItem(LS_TOKEN, token);
    set({ user, token });
  },

  setTenant: (tenant) => {
    localStorage.setItem(LS_TENANT, JSON.stringify(tenant));
    set({ tenant });
  },

  logout: () => {
    localStorage.removeItem(LS_USER);
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_TENANT);
    set({ user: null, token: null, tenant: null });
  },
}));
