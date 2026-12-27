import { type UIMessage, validateUIMessages } from "ai";

const MAX_MESSAGES = 60;

/** Long chats keep working: only the recent turns are sent to the model. */
function recentMessages(messages: unknown[]): unknown[] {
  if (messages.length <= MAX_MESSAGES) return messages;
  const recent = messages.slice(-MAX_MESSAGES);
  const firstUserTurn = recent.findIndex(
    (message) =>
      typeof message === "object" &&
      message !== null &&
      "role" in message &&
      message.role === "user",
  );
  return recent.slice(Math.max(firstUserTurn, 0));
}

export async function readChatMessages(
  request: Request,
): Promise<UIMessage[] | null> {
  const body: unknown = await request.json().catch(() => null);
  const messages =
    typeof body === "object" && body !== null && "messages" in body
      ? body.messages
      : undefined;

  if (!Array.isArray(messages)) return null;

  try {
    return await validateUIMessages({ messages: recentMessages(messages) });
  } catch {
    return null;
  }
}

export function invalidChatResponse(): Response {
  return Response.json({ error: "Invalid chat request" }, { status: 400 });
}
