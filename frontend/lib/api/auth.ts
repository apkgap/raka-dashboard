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

export type UpdateProfileInput = {
  display_name: string;
  phone: string;
  bio: string;
};

export async function updateProfile(input: UpdateProfileInput): Promise<User> {
  await ensureCsrf();
  return apiFetch<User>("/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export type ChangePasswordInput = {
  current_password: string;
  new_password: string;
};

export type ChangePasswordResponse = {
  changed: boolean;
  revoked_sessions: number;
};

export async function changePassword(
  input: ChangePasswordInput,
): Promise<ChangePasswordResponse> {
  await ensureCsrf();
  return apiFetch<ChangePasswordResponse>("/auth/password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type SessionItem = {
  ref: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
  is_current: boolean;
};

export async function listSessions(): Promise<SessionItem[]> {
  const res = await apiFetch<{ sessions: SessionItem[] }>("/auth/sessions");
  return res.sessions ?? [];
}

export async function revokeSession(ref: string): Promise<void> {
  await ensureCsrf();
  await apiFetch<void>(`/auth/sessions/${encodeURIComponent(ref)}`, {
    method: "DELETE",
  });
}

export async function revokeOtherSessions(): Promise<{ revoked: number }> {
  await ensureCsrf();
  return apiFetch<{ revoked: number }>("/auth/sessions/revoke-others", {
    method: "POST",
  });
}