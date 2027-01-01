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

export type AssistantStatusResponse = {
  configured: boolean;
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
