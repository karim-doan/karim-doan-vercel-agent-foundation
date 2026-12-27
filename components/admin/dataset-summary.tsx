import { Database } from "lucide-react";
import { ToolError } from "@/components/chat/tool-states";
import type { BackOfficeResult } from "@/lib/admin-dataset";

function describeRange(meta: Record<string, unknown>): string | null {
  const { from, to } = meta;
  return typeof from === "string" && typeof to === "string"
    ? `${from.slice(0, 10)} to ${to.slice(0, 10)}`
    : null;
}

export function DatasetSummary({
  label,
  result,
}: {
  label: string;
  result: BackOfficeResult;
}) {
  if (!result.ok) {
    return <ToolError message={`${label}: ${result.error}`} />;
  }

  const range = describeRange(result.meta);

  return (
    <div className="flex items-start gap-2 text-sm text-muted-foreground">
      <Database className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        {label}: {result.rowCount === 0 ? "no records" : `${result.rowCount} records`}
        {range && ` (${range})`}
      </span>
    </div>
  );
}
