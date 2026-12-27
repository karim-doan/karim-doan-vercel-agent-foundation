import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { buildAdminInstructions } from "../admin-agent";
import { readMemory } from "../admin-sandbox";
import { adminTools } from "../admin-tools";
import { ADMIN_MODEL } from "../models";

const MAX_STEPS = 16;

async function readMemoryStep(): Promise<string> {
  "use step";
  return readMemory();
}

export async function adminChatFlow(messages: UIMessage[]) {
  "use workflow";

  // An unreachable sandbox should not take down questions that need no memory.
  const memory = await readMemoryStep().catch(() => null);

  const agent = new WorkflowAgent({
    model: ADMIN_MODEL,
    instructions: buildAdminInstructions(
      memory,
      new Date().toISOString().slice(0, 10),
    ),
    tools: adminTools,
    includeMessagesInToolExecution: false,
  });

  await agent.stream({
    messages: await convertToModelMessages(messages, {
      tools: adminTools,
      ignoreIncompleteToolCalls: true,
    }),
    writable: getWritable<ModelCallStreamPart>(),
    stopWhen: isStepCount(MAX_STEPS),
  });
}
