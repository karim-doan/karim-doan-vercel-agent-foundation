import type { UIMessage } from "ai";

/**
 * A failed model call still ends the stream, leaving a reply with nothing to
 * show. Where a written answer is required, tool output alone also counts as
 * missing.
 */
export function isReplyMissing(
  messages: UIMessage[],
  { requireAnswer = false } = {},
): boolean {
  const last = messages.at(-1);
  if (!last) return false;
  if (last.role === "user") return true;

  const hasText = (part: UIMessage["parts"][number]) =>
    part.type === "text" && part.text.trim().length > 0;
  if (requireAnswer) {
    const finalPart = last.parts.findLast(
      (part) => hasText(part) || part.type.startsWith("tool-"),
    );
    return !finalPart || !hasText(finalPart);
  }
  return !last.parts.some(
    (part) => part.type.startsWith("tool-") || hasText(part),
  );
}
