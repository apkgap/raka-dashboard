import { apiFetch, ensureCsrf } from "./client";

export type AssistantMessage = {
  role: "user" | "assistant";
  text: string;
};

export type AssistantAudioInput = {
  mime_type: string;
  data_base64: string;
};

export type AssistantImageInput = {
  mime_type: string;
  data_base64: string;
};

export type AssistantPendingAction = {
  type: "create_order" | "create_product" | "update_order" | "update_tracking";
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

export type AssistantChartSeries = {
  name: string;
  kind?: "revenue" | "profit" | "orders";
  values: number[];
};

export type AssistantChartData = {
  type: "bar" | "line" | "pie";
  title: string;
  subtitle?: string;
  unit?: string;
  labels: string[];
  series: AssistantChartSeries[];
};

export type AssistantChatResponse = {
  conversation_id?: number;
  user_message_id?: number;
  assistant_message_id?: number;
  reply: string;
  model: string;
  tool_calls_used?: string[];
  pending_action?: AssistantPendingAction;
  chart?: AssistantChartData;
};

export type AssistantConversationSummary = {
  id: number;
  title: string;
  provider: string;
  model: string;
  message_count: number;
  created_at: string;
  updated_at: string;
};

export type AssistantHistoryMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
  tool_calls_used?: string[];
  pending_action?: AssistantPendingAction;
  chart?: AssistantChartData;
  action_state?: "pending" | "confirmed" | "cancelled";
  confirmed_href?: string;
  confirmed_summary?: string;
  created_at: string;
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
  conversationId?: number | null,
  image?: AssistantImageInput,
): Promise<AssistantChatResponse> {
  await ensureCsrf();
  return apiFetch<AssistantChatResponse>("/assistant/chat", {
    method: "POST",
    body: JSON.stringify({
      conversation_id: conversationId || undefined,
      messages,
      audio,
      image,
    }),
  });
}

export async function confirmAssistantAction(
  action: Pick<AssistantPendingAction, "type" | "payload">,
  messageId?: number | null,
): Promise<AssistantConfirmResponse> {
  await ensureCsrf();
  return apiFetch<AssistantConfirmResponse>("/assistant/confirm", {
    method: "POST",
    body: JSON.stringify({
      message_id: messageId || undefined,
      type: action.type,
      payload: action.payload,
    }),
  });
}

export async function listAssistantConversations(): Promise<{
  conversations: AssistantConversationSummary[];
}> {
  return apiFetch<{ conversations: AssistantConversationSummary[] }>(
    "/assistant/conversations",
  );
}

export async function getAssistantConversation(id: number): Promise<{
  conversation: AssistantConversationSummary;
  messages: AssistantHistoryMessage[];
}> {
  return apiFetch<{
    conversation: AssistantConversationSummary;
    messages: AssistantHistoryMessage[];
  }>(`/assistant/conversations/${id}`);
}

export async function deleteAssistantConversation(id: number): Promise<{ ok: boolean }> {
  await ensureCsrf();
  return apiFetch<{ ok: boolean }>(`/assistant/conversations/${id}`, {
    method: "DELETE",
  });
}

export async function updateAssistantMessageActionState(
  messageId: number,
  actionState: "cancelled" | "pending",
): Promise<{ ok: boolean }> {
  await ensureCsrf();
  return apiFetch<{ ok: boolean }>(`/assistant/messages/${messageId}`, {
    method: "PATCH",
    body: JSON.stringify({ action_state: actionState }),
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
