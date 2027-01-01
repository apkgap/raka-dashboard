import type { User } from "@/types/api";

import { API_BASE_URL, apiFetch, ensureCsrf } from "./client";

export type AvatarUploadResponse = {
  avatar_url: string;
  size_bytes: number;
  mime_type: string;
};

export function resolveAvatarUrl(avatarUrl?: string): string {
  if (!avatarUrl) return "";
  if (/^https?:\/\//i.test(avatarUrl) || avatarUrl.startsWith("data:")) {
    return avatarUrl;
  }
  const normalized = avatarUrl.startsWith("/") ? avatarUrl : `/${avatarUrl}`;
  return `${API_BASE_URL}${normalized}`;
}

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

export async function uploadAvatar(file: File | Blob, filename = "avatar.webp"): Promise<AvatarUploadResponse> {
  await ensureCsrf();
  const form = new FormData();
  form.append("file", file, filename);
  return apiFetch<AvatarUploadResponse>("/auth/avatar", {
    method: "POST",
    body: form,
  });
}

export async function deleteAvatar(): Promise<void> {
  await ensureCsrf();
  await apiFetch<void>("/auth/avatar", { method: "DELETE" });
}