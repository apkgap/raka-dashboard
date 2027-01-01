"use client";

import { create } from "zustand";

import {errorCode} from "@/lib/error-pages";
import * as authApi from "@/lib/api/auth";
import { ApiError, ensureCsrf } from "@/lib/api/client";
import type { User } from "@/types/api";

type AuthStatus = "unavailable" | "idle" | "loading" | "authenticated" | "unauthenticated";

type AuthState = {
  user: User | null;
  status: AuthStatus;
  bootstrapCode?:string;
  error: string | null;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: "idle",
  error: null,

  bootstrap: async () => {
    const current = get().status;
    if (current === "loading" || current === "authenticated") {
      return;
    }

    set({ status: "loading", error: null });

    try {
      const user = await authApi.me();
      await ensureCsrf().catch(() => undefined);
      set({ user, status: "authenticated", error: null });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        set({ user: null, status: "unauthenticated", error: null });
        return;
      }

      set({
        user: null,
        status: "unavailable",
        bootstrapCode:errorCode(error),
        error:
          error instanceof Error
            ? error.message
            : "ไม่สามารถเชื่อมต่อระบบได้",
      });
    }
  },

  login: async (email, password) => {
    set({ status: "loading", error: null });

    try {
      const user = await authApi.login(email, password);
      await ensureCsrf().catch(() => undefined);
      set({ user, status: "authenticated", error: null });
    } catch (error) {
      set({
        user: null,
        status: "unauthenticated",
        error:
          error instanceof Error
            ? error.message
            : "เข้าสู่ระบบไม่สำเร็จ",
      });
      throw error;
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } catch {
      // Session/CSRF may already be missing or expired; always clear local state.
    } finally {
      set({ user: null, status: "unauthenticated", error: null });
    }
  },

  clearError: () => set({ error: null }),
}));