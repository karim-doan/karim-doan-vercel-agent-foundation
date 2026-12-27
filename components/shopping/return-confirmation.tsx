import { CheckCircle2 } from "lucide-react";
import type { ReturnOrderResult } from "@/lib/tools";
import { ToolError } from "@/components/chat/tool-states";

export function ReturnConfirmation({ result }: { result: ReturnOrderResult }) {
  if (!result.ok) return <ToolError message={result.error} />;

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-border bg-card p-3 text-sm"
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="font-medium">
          {result.alreadyInProgress
            ? `Return for order ${result.orderId} is already in progress`
            : `Return filed for order ${result.orderId}`}
        </p>
        <p className="text-xs text-muted-foreground">
          {result.itemCount} {result.itemCount === 1 ? "item" : "items"} ·
          order total {result.orderTotalFormatted}. A decision usually arrives
          within a minute.
        </p>
      </div>
    </div>
  );
}
