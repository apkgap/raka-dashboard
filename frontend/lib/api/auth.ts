import type { User } from "@/types/api";

import { apiFetch, ensureCsrf } from "./client";

export async function login(email: string, password: string): Promise<User> {
  await ensureCsrf();
  return apiFetch<User>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function me(): Promise<User> {
  return apiFetch<User>("/auth/me");
}

export async function logout(): Promise<void> {
  await apiFetch<void>("/auth/logout", { method: "POST" });
}