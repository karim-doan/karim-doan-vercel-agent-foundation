import {
  createModelCallToUIChunkTransform,
  type ModelCallStreamPart,
} from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";

interface ChatRun {
  runId: string;
  readable: ReadableStream<ModelCallStreamPart>;
}

export function chatStreamResponse(run: ChatRun): Response {
  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(createModelCallToUIChunkTransform()),
    headers: { "x-workflow-run-id": run.runId },
  });
}

/** Only replays runs of the named workflow, so one chat cannot read another's. */
export async function resumeChatStreamResponse(
  request: Request,
  runId: string,
  workflowName: "chatFlow" | "adminChatFlow",
): Promise<Response> {
  const startIndex = Number(
    new URL(request.url).searchParams.get("startIndex") ?? "0",
  );
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json(
      { error: "startIndex must be a non-negative integer" },
      { status: 400 },
    );
  }

  const run = getRun(runId);
  if (
    !(await run.exists) ||
    !(await run.workflowName).endsWith(`//${workflowName}`)
  ) {
    return new Response(null, { status: 204 });
  }

  // Read from the start so the transform can rebuild message state before
  // skipping the chunks the client already has.
  const stream = run
    .getReadable<ModelCallStreamPart>({ startIndex: 0 })
    .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: startIndex }));

  return createUIMessageStreamResponse({
    stream,
    headers: { "x-workflow-run-id": runId },
  });
}
