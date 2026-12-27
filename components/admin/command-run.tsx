import { Terminal } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import type { BashResult } from "@/lib/admin-workspace-tools";

function CommandBlock({ label, text }: { label: string; text: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 font-mono text-xs"
    >
      {text}
    </pre>
  );
}

function statusLabel(result: BashResult | undefined, failed: boolean): string {
  if (failed) return "Command failed";
  if (!result) return "Running command…";
  return result.ok ? "Command finished" : result.error;
}

export function CommandRun({
  command,
  result,
  failed = false,
}: {
  command: string | undefined;
  result?: BashResult;
  failed?: boolean;
}) {
  const isFailure = failed || result?.ok === false;
  const isRunning = !failed && !result;

  return (
    <details open className="w-full min-w-0 rounded-md border p-2 text-sm">
      <summary
        className={`flex cursor-pointer items-center gap-2 ${isFailure ? "text-destructive" : "text-muted-foreground"}`}
      >
        {isRunning ? (
          <Spinner aria-hidden="true" />
        ) : (
          <Terminal className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span role="status">{statusLabel(result, failed)}</span>
      </summary>
      <div className="mt-2 space-y-2">
        {command && <CommandBlock label="Command" text={command} />}
        {result?.stdout && <CommandBlock label="Output" text={result.stdout} />}
        {result?.stderr && <CommandBlock label="Errors" text={result.stderr} />}
      </div>
    </details>
  );
}
