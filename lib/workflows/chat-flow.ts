import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { SHOPPING_INSTRUCTIONS } from "../agent";
import { SHOPPING_MODEL } from "../models";
import { shoppingTools } from "../tools";

const MAX_STEPS = 8;

export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  const agent = new WorkflowAgent({
    model: SHOPPING_MODEL,
    instructions: SHOPPING_INSTRUCTIONS,
    tools: shoppingTools,
    includeMessagesInToolExecution: false,
  });

  await agent.stream({
    messages: await convertToModelMessages(messages, {
      tools: shoppingTools,
      ignoreIncompleteToolCalls: true,
    }),
    writable: getWritable<ModelCallStreamPart>(),
    stopWhen: isStepCount(MAX_STEPS),
  });
}
