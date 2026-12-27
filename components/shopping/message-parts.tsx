import { MessageResponse } from "@/components/ai-elements/message";
import { ToolError, ToolLoading } from "@/components/chat/tool-states";
import type { ShoppingMessage } from "@/lib/shopping-message";
import { CategoriesList } from "./categories-list";
import { ProductDetails } from "./product-details";
import { ProductResults } from "./product-results";
import { ReturnConfirmation } from "./return-confirmation";

const TOOL_FAILURE_MESSAGE =
  "Something went wrong on our side. Please try again in a moment.";

export function ShoppingMessageParts({
  message,
  isStreaming,
}: {
  message: ShoppingMessage;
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

      case "tool-searchProducts":
        switch (part.state) {
          case "output-available":
            return <ProductResults key={part.toolCallId} result={part.output} />;
          case "output-error":
            return <ToolError key={part.toolCallId} message={TOOL_FAILURE_MESSAGE} />;
          default:
            return <ToolLoading key={part.toolCallId} label="Searching the catalog…" />;
        }

      case "tool-getAllCategories":
        switch (part.state) {
          case "output-available":
            return <CategoriesList key={part.toolCallId} result={part.output} />;
          case "output-error":
            return <ToolError key={part.toolCallId} message={TOOL_FAILURE_MESSAGE} />;
          default:
            return <ToolLoading key={part.toolCallId} label="Loading categories…" />;
        }

      case "tool-getProductDetails":
        switch (part.state) {
          case "output-available":
            return <ProductDetails key={part.toolCallId} result={part.output} />;
          case "output-error":
            return <ToolError key={part.toolCallId} message={TOOL_FAILURE_MESSAGE} />;
          default:
            return <ToolLoading key={part.toolCallId} label="Looking up product details…" />;
        }

      case "tool-returnOrder":
        switch (part.state) {
          case "output-available":
            return <ReturnConfirmation key={part.toolCallId} result={part.output} />;
          case "output-error":
            return <ToolError key={part.toolCallId} message={TOOL_FAILURE_MESSAGE} />;
          default:
            return <ToolLoading key={part.toolCallId} label="Filing your return…" />;
        }

      default:
        return null;
    }
  });
}
