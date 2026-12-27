"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import { AdminMessageParts } from "@/components/admin/message-parts";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { ToolError, ToolLoading } from "@/components/chat/tool-states";
import { Button } from "@/components/ui/button";
import type { AdminMessage } from "@/lib/admin-message";
import { isReplyMissing } from "@/lib/chat-message";

const SUGGESTIONS = [
  "Which products have the highest return rates?",
  "Which top sellers are low on stock?",
  "Summarize open urgent support tickets",
  "Summarize this week's revenue",
];

export function AdminAgentChat() {
  const [chatNumber, setChatNumber] = useState(0);

  return (
    <ChatSession
      key={chatNumber}
      onReset={() => setChatNumber((current) => current + 1)}
    />
  );
}

function ChatSession({ onReset }: { onReset: () => void }) {
  const [input, setInput] = useState("");
  const [transport] = useState(
    () => new WorkflowChatTransport<AdminMessage>({ api: "/api/admin/chat" }),
  );

  const { messages, sendMessage, status, error, stop, regenerate } =
    useChat<AdminMessage>({ transport });

  const isBusy = status === "submitted" || status === "streaming";
  const replyMissing =
    status === "ready" && isReplyMissing(messages, { requireAnswer: true });

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    void sendMessage({ text: trimmed });
    setInput("");
  };

  const handleSubmit = (message: PromptInputMessage) => send(message.text ?? "");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              title="Ask about store operations"
              description="Support tickets, returns, inventory and sales."
            />
          ) : (
            messages.map((message, index) => (
              <Message key={message.id} from={message.role}>
                <MessageContent>
                  <AdminMessageParts
                    message={message}
                    isStreaming={isBusy && index === messages.length - 1}
                  />
                </MessageContent>
              </Message>
            ))
          )}
          {status === "submitted" && <ToolLoading label="Thinking…" />}
          {(error || replyMissing) && (
            <div className="space-y-2">
              <ToolError message="The assistant couldn't complete that request. If you have been signed out, reload the page and sign in again." />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void regenerate()}
              >
                Try again
              </Button>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex flex-col gap-3 border-t p-3">
        {messages.length === 0 && (
          <Suggestions>
            {SUGGESTIONS.map((suggestion) => (
              <Suggestion key={suggestion} suggestion={suggestion} onClick={send} />
            ))}
          </Suggestions>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
              placeholder="Ask the admin agent…"
              aria-label="Message the admin assistant"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={onReset}>
                  <MessageSquarePlus aria-hidden="true" />
                  New chat
                </Button>
              )}
            </PromptInputTools>
            <PromptInputSubmit
              status={status}
              onStop={stop}
              disabled={!isBusy && !input.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
