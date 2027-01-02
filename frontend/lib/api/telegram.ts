import { apiFetch, ensureCsrf } from "./client";

export type TelegramSettingsResponse = {
  enabled: boolean;
  has_bot_token: boolean;
  bot_token_masked: string;
  token_source: "database" | "env" | "none";
  chat_id: string;
  chat_id_source: "database" | "env" | "none";
  digest_hour: number;
  digest_minute: number;
  configured: boolean;
  updated_at?: string | null;
};

export type UpdateTelegramSettingsInput = {
  enabled?: boolean;
  bot_token?: string;
  clear_bot_token?: boolean;
  chat_id?: string;
  digest_hour?: number;
  digest_minute?: number;
};

export async function getTelegramSettings(): Promise<TelegramSettingsResponse> {
  return apiFetch<TelegramSettingsResponse>("/settings/telegram");
}

export async function updateTelegramSettings(
  input: UpdateTelegramSettingsInput,
): Promise<TelegramSettingsResponse> {
  await ensureCsrf();
  return apiFetch<TelegramSettingsResponse>("/settings/telegram", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function testTelegramNotification(): Promise<{ sent?: boolean }> {
  await ensureCsrf();
  return apiFetch<{ sent?: boolean }>("/notifications/telegram/test", {
    method: "POST",
  });
}

export async function sendTelegramDigestNow(): Promise<{
  sent: boolean;
  message: string;
}> {
  await ensureCsrf();
  return apiFetch<{ sent: boolean; message: string }>(
    "/notifications/telegram/digest",
    { method: "POST" },
  );
}
