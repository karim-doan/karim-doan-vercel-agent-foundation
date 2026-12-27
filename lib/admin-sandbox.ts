import { Sandbox } from "@vercel/sandbox";

const SANDBOX_NAME = "ship-shop-admin";
const SESSION_TIMEOUT_MS = 10 * 60_000;
const COMMAND_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_CHARS = 4_000;
const MAX_MEMORY_CHARS = 8_000;

export const SANDBOX_DIR = "/vercel/sandbox";
export const MEMORY_PATH = `${SANDBOX_DIR}/memory.md`;
const DATA_DIR = `${SANDBOX_DIR}/data`;

export interface CommandOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export async function getAdminSandbox(): Promise<Sandbox> {
  const sandbox = await Sandbox.getOrCreate({
    name: SANDBOX_NAME,
    persistent: true,
    snapshotExpiration: 0,
    keepLastSnapshots: { count: 1, expiration: 0 },
    // Commands are model-written and see customer text, so they get no egress.
    networkPolicy: "deny-all",
    timeout: SESSION_TIMEOUT_MS,
  });
  // Old data files are dropped so later analyses cannot read stale store data.
  await sandbox.runCommand("bash", [
    "-c",
    `mkdir -p ${DATA_DIR} && find ${DATA_DIR} -type f -mmin +60 -delete`,
  ]);
  return sandbox;
}

function truncate(output: string): string {
  return output.length > MAX_OUTPUT_CHARS
    ? `${output.slice(0, MAX_OUTPUT_CHARS)}\n[output truncated]`
    : output;
}

export async function runInSandbox(
  sandbox: Sandbox,
  command: string,
): Promise<CommandOutput> {
  const finished = await sandbox.runCommand({
    cmd: "bash",
    args: ["-c", command],
    cwd: SANDBOX_DIR,
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  return {
    exitCode: finished.exitCode,
    stdout: truncate(await finished.stdout()),
    stderr: truncate(await finished.stderr()),
  };
}

export async function writeDataFile(
  fileName: string,
  data: unknown,
): Promise<string> {
  const sandbox = await getAdminSandbox();
  const path = `${DATA_DIR}/${fileName.replace(/[^\w.-]/g, "_")}`;
  await sandbox.writeFiles([
    { path, content: Buffer.from(JSON.stringify(data)) },
  ]);
  return path;
}

export async function readMemory(): Promise<string> {
  const sandbox = await getAdminSandbox();
  const file = await sandbox.readFileToBuffer({ path: MEMORY_PATH });
  return file?.toString("utf8").slice(-MAX_MEMORY_CHARS).trim() ?? "";
}

export async function appendMemory(note: string): Promise<void> {
  const sandbox = await getAdminSandbox();
  // The note is passed as an argument, never interpolated, and only appended
  // once so that a retried step does not duplicate it.
  const finished = await sandbox.runCommand("bash", [
    "-c",
    'grep -qxF -- "$1" "$2" 2>/dev/null || printf "%s\\n" "$1" >> "$2"',
    "append-memory",
    `- ${note}`,
    MEMORY_PATH,
  ]);
  if (finished.exitCode !== 0) {
    throw new Error("Could not write to the memory file");
  }
}
