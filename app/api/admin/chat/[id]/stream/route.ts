import { isAdminAuthenticated, unauthorizedResponse } from "@/lib/admin-guard";
import { resumeChatStreamResponse } from "@/lib/chat-stream";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) return unauthorizedResponse();

  const { id } = await params;
  return resumeChatStreamResponse(request, id, "adminChatFlow");
}
