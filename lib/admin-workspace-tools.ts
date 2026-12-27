import { tool } from "ai";
import { z } from "zod";
import { ADMIN_PASSWORD } from "./admin-auth";
import {
  appendMemory,
  type CommandOutput,
  getAdminSandbox,
  runInSandbox,
} from "./admin-sandbox";
import type { ToolFailure } from "./tool-errors";

export type BashResult =
  | ({ ok: true } & CommandOutput)
  | ({ ok: false; error: string } & Partial<CommandOutput>);

export type SaveMemoryResult = { ok: true; note: string } | ToolFailure;

// Connecting is its own step so it can be retried while the command cannot.
async function connectSandboxStep(): Promise<void> {
  "use step";
  await getAdminSandbox();
}

async function bashStep(command: string): Promise<BashResult> {
  "use step";
  try {
    const sandbox = await getAdminSandbox();
    const output = await runInSandbox(sandbox, command);
    return output.exitCode === 0
      ? { ok: true, ...output }
      : {
          ok: false,
          error: `The command failed or timed out (exit code ${output.exitCode}).`,
          ...output,
        };
  } catch (error) {
    console.error("[admin] sandbox command failed:", error);
    return { ok: false, error: "The sandbox could not run the command." };
  }
}
// A command may have side effects, so it is never re-run automatically.
bashStep.maxRetries = 0;

async function saveMemoryStep(note: string): Promise<SaveMemoryResult> {
  "use step";
  const secrets = [process.env.BYPASS_SECRET, ADMIN_PASSWORD];
  if (secrets.some((secret) => secret && note.includes(secret))) {
    return { ok: false, error: "Secrets cannot be saved to memory." };
  }
  const singleLine = note.replace(/\s+/g, " ");
  await appendMemory(singleLine);
  return { ok: true, note: singleLine };
}

export const adminWorkspaceTools = {
  bash: tool({
    description:
      "Run a bash command in an isolated sandbox without network access. node, python3 and jq are available. Use it for every calculation and join over the data files.",
    inputSchema: z.object({ command: z.string().trim().min(1).max(8_000) }),
    execute: async ({ command }) => {
      await connectSandboxStep();
      return bashStep(command);
    },
  }),
  saveMemory: tool({
    description:
      "Append one durable note (preference, correction or business context) to persistent memory for future conversations.",
    inputSchema: z.object({ note: z.string().trim().min(3).max(500) }),
    execute: ({ note }) => saveMemoryStep(note),
  }),
};
