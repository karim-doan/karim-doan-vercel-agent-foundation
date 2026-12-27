import { start } from "workflow/api";
import { invalidChatResponse, readChatMessages } from "@/lib/chat-request";
import { chatStreamResponse } from "@/lib/chat-stream";
import { chatFlow } from "@/lib/workflows/chat-flow";

export async function POST(request: Request) {
  const messages = await readChatMessages(request);
  if (!messages) return invalidChatResponse();

  return chatStreamResponse(await start(chatFlow, [messages]));
}
