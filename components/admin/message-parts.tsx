import { MessageResponse } from "@/components/ai-elements/message";
import { ToolError, ToolLoading } from "@/components/chat/tool-states";
import type { AdminMessage } from "@/lib/admin-message";
import { CommandRun } from "./command-run";
import { DatasetSummary } from "./dataset-summary";

const DATASET_LABELS = {
  "tool-getSupportTickets": "Support tickets",
  "tool-getReturnsHistory": "Returns history",
  "tool-getInventoryStock": "Inventory",
  "tool-getSalesAnalytics": "Sales",
} as const;

export function AdminMessageParts({
  message,
  isStreaming,
}: {
  message: AdminMessage;
  isStreaming: boolean;
}) {
  return message.parts.map((part, index) => {
    switch (part.type) {
      case "text":
        return part.text ? (
          <MessageResponse key={index} isAnimating={isStreaming}>
            {part.text}
          </MessageResponse>
        ) : null;

      case "tool-getSupportTickets":
      case "tool-getReturnsHistory":
      case "tool-getInventoryStock":
      case "tool-getSalesAnalytics": {
        const label = DATASET_LABELS[part.type];
        switch (part.state) {
          case "output-available":
            return (
              <DatasetSummary key={part.toolCallId} label={label} result={part.output} />
            );
          case "output-error":
            return (
              <ToolError key={part.toolCallId} message={`${label} could not be loaded.`} />
            );
          default:
            return (
              <ToolLoading key={part.toolCallId} label={`Loading ${label.toLowerCase()}…`} />
            );
        }
      }

      case "tool-searchProducts":
      case "tool-getAllCategories":
        switch (part.state) {
          case "output-available":
            return part.output.ok ? null : (
              <ToolError key={part.toolCallId} message={part.output.error} />
            );
          case "output-error":
            return (
              <ToolError key={part.toolCallId} message="The catalog could not be searched." />
            );
          default:
            return <ToolLoading key={part.toolCallId} label="Checking the catalog…" />;
        }

      case "tool-bash":
        return (
          <CommandRun
            key={part.toolCallId}
            command={part.input?.command}
            result={part.state === "output-available" ? part.output : undefined}
            failed={part.state === "output-error"}
          />
        );

      case "tool-saveMemory":
        switch (part.state) {
          case "output-available":
            return part.output.ok ? (
              <p key={part.toolCallId} className="text-sm text-muted-foreground">
                Saved to memory: {part.output.note}
              </p>
            ) : (
              <ToolError key={part.toolCallId} message={part.output.error} />
            );
          case "output-error":
            return (
              <ToolError key={part.toolCallId} message="The note was not saved." />
            );
          default:
            return <ToolLoading key={part.toolCallId} label="Saving to memory…" />;
        }

      default:
        return null;
    }
  });
}
