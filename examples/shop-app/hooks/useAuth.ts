import { create } from "zustand";
import { loadJSON, saveJSON } from "@/lib/storage";

interface AuthState {
  token: string | null;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  restore: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  token: null,
  signIn: async (token) => {
    await saveJSON("auth", token);
    set({ token });
  },
  signOut: async () => {
    await saveJSON("auth", null);
    set({ token: null });
  },
  restore: async () => {
    set({ token: await loadJSON<string | null>("auth", null) });
  },
}));
