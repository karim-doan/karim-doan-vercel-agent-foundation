import { start } from "workflow/api";
import { isAdminAuthenticated, unauthorizedResponse } from "@/lib/admin-guard";
import { invalidChatResponse, readChatMessages } from "@/lib/chat-request";
import { chatStreamResponse } from "@/lib/chat-stream";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return unauthorizedResponse();

  const messages = await readChatMessages(request);
  if (!messages) return invalidChatResponse();

  return chatStreamResponse(await start(adminChatFlow, [messages]));
}
