import { apiFetch, ensureCsrf } from "./client";

export type LineSettingsResponse = {
  enabled: boolean;
  has_access_token: boolean;
  access_token_masked: string;
  token_source: "database" | "env" | "none";
  target_id: string;
  target_id_source: "database" | "env" | "none";
  digest_hour: number;
  digest_minute: number;
  configured: boolean;
  updated_at?: string | null;
};

export type UpdateLineSettingsInput = {
  enabled?: boolean;
  channel_access_token?: string;
  clear_access_token?: boolean;
  target_id?: string;
  digest_hour?: number;
  digest_minute?: number;
};

export async function getLineSettings(): Promise<LineSettingsResponse> {
  return apiFetch<LineSettingsResponse>("/settings/line", { cache: "no-store" });
}

export async function updateLineSettings(
  input: UpdateLineSettingsInput,
): Promise<LineSettingsResponse> {
  await ensureCsrf();
  return apiFetch<LineSettingsResponse>("/settings/line", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function testLineNotification(): Promise<{ sent: boolean }> {
  await ensureCsrf();
  return apiFetch<{ sent: boolean }>("/notifications/line/test", {
    method: "POST",
  });
}

export async function sendLineDigestNow(): Promise<{
  sent: boolean;
  message: string;
}> {
  await ensureCsrf();
  return apiFetch<{ sent: boolean; message: string }>(
    "/notifications/line/digest",
    {
      method: "POST",
    },
  );
}
