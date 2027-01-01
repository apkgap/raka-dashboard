import { apiFetch, ensureCsrf } from "./client";

export type AssistantMessage = {
  role: "user" | "assistant";
  text: string;
};

export type AssistantAudioInput = {
  mime_type: string;
  data_base64: string;
};

export type AssistantPendingAction = {
  type: "create_order" | "create_product" | "update_order";
  title: string;
  summary: string;
  payload: Record<string, unknown>;
};

export type AssistantProvider =
  | "gemini"
  | "openrouter"
  | "deepseek"
  | "openai_compat"
  | "coze";

export type AssistantStatusResponse = {
  configured: boolean;
  enabled?: boolean;
  provider?: AssistantProvider;
  model: string;
};

export type AssistantChatResponse = {
  reply: string;
  model: string;
  tool_calls_used?: string[];
  pending_action?: AssistantPendingAction;
};

export type AssistantConfirmResponse = {
  ok: boolean;
  summary: string;
  ref_id: string;
  href: string;
};

export async function getAssistantStatus(): Promise<AssistantStatusResponse> {
  return apiFetch<AssistantStatusResponse>("/assistant/status");
}

export async function sendAssistantChat(
  messages: AssistantMessage[],
  audio?: AssistantAudioInput,
): Promise<AssistantChatResponse> {
  await ensureCsrf();
  return apiFetch<AssistantChatResponse>("/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ messages, audio }),
  });
}

export async function confirmAssistantAction(
  action: Pick<AssistantPendingAction, "type" | "payload">,
): Promise<AssistantConfirmResponse> {
  await ensureCsrf();
  return apiFetch<AssistantConfirmResponse>("/assistant/confirm", {
    method: "POST",
    body: JSON.stringify({ type: action.type, payload: action.payload }),
  });
}

export type AssistantSettingsResponse = {
  enabled: boolean;
  provider: AssistantProvider;
  base_url: string;
  bot_id: string;
  model: string;
  has_api_key: boolean;
  api_key_masked: string;
  key_source: "database" | "env" | "none";
  system_prompt_extra: string;
  updated_at?: string | null;
};

export type UpdateAssistantSettingsInput = {
  enabled?: boolean;
  provider?: AssistantProvider;
  base_url?: string;
  bot_id?: string;
  model?: string;
  api_key?: string;
  clear_api_key?: boolean;
  system_prompt_extra?: string;
};

export type TestAssistantSettingsResponse = {
  ok: boolean;
  provider?: AssistantProvider;
  model: string;
  reply: string;
};

export async function getAssistantSettings(): Promise<AssistantSettingsResponse> {
  return apiFetch<AssistantSettingsResponse>("/settings/assistant");
}

export async function updateAssistantSettings(
  input: UpdateAssistantSettingsInput,
): Promise<AssistantSettingsResponse> {
  await ensureCsrf();
  return apiFetch<AssistantSettingsResponse>("/settings/assistant", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function testAssistantSettings(): Promise<TestAssistantSettingsResponse> {
  await ensureCsrf();
  return apiFetch<TestAssistantSettingsResponse>("/settings/assistant/test", {
    method: "POST",
  });
}
