"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { useState } from "react";
import { AdminMessageParts } from "@/components/admin/message-parts";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ReplyError } from "@/components/chat/reply-error";
import { ToolLoading } from "@/components/chat/tool-states";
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
  const [transport] = useState(
    () => new WorkflowChatTransport<AdminMessage>({ api: "/api/admin/chat" }),
  );

  const { messages, sendMessage, status, error, stop, regenerate } =
    useChat<AdminMessage>({ transport });

  const isBusy = status === "submitted" || status === "streaming";
  const replyMissing =
    status === "ready" && isReplyMissing(messages, { requireAnswer: true });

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
            <ReplyError
              message="The assistant couldn't complete that request. If you have been signed out, reload the page and sign in again."
              onRetry={() => void regenerate()}
            />
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <ChatComposer
        label="Message the admin assistant"
        placeholder="Ask the admin agent…"
        suggestions={SUGGESTIONS}
        hasMessages={messages.length > 0}
        status={status}
        onSend={(text) => void sendMessage({ text })}
        onStop={stop}
        onReset={onReset}
      />
    </div>
  );
}
