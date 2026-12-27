import { ToolError } from "@/components/chat/tool-states";
import { Button } from "@/components/ui/button";

export function ReplyError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-2">
      <ToolError message={message} />
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
