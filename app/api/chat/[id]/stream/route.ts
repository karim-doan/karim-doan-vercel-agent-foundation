import { resumeChatStreamResponse } from "@/lib/chat-stream";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return resumeChatStreamResponse(request, id, "chatFlow");
}
