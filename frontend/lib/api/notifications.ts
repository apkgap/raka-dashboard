import { apiFetch, ensureCsrf } from "./client";

export type NotificationType = "calendar" | "order" | "payment" | "system";
export type NotificationSeverity = "info" | "warn" | "danger";

export type NotificationItem = {
  id: number;
  user_id?: number | null;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  body: string;
  href: string;
  read_at?: string | null;
  created_at: string;
};

export type NotificationListResponse = {
  items: NotificationItem[];
  unread_count: number;
};

export async function getNotifications(): Promise<NotificationListResponse> {
  return apiFetch<NotificationListResponse>("/notifications");
}

export async function markNotificationRead(id: number): Promise<{ ok: boolean }> {
  await ensureCsrf();
  return apiFetch<{ ok: boolean }>(`/notifications/${id}/read`, {
    method: "POST",
  });
}

export async function markAllNotificationsRead(): Promise<{ ok: boolean }> {
  await ensureCsrf();
  return apiFetch<{ ok: boolean }>("/notifications/read-all", {
    method: "POST",
  });
}
