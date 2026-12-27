"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { nanoid } from "nanoid";
import { useEffect, useMemo, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { ShoppingMessageParts } from "@/components/shopping/message-parts";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ReplyError } from "@/components/chat/reply-error";
import { ToolLoading } from "@/components/chat/tool-states";
import { isReplyMissing } from "@/lib/chat-message";
import type { ShoppingMessage } from "@/lib/shopping-message";

const SESSION_KEY = "ship-shop-agent:session";
const RUN_KEY = "ship-shop-agent:run";

const SUGGESTIONS = [
  "What categories do you sell?",
  "Show me hoodies",
  "Tell me about the backpack",
  "I'd like to return order 11111",
];

interface StoredSession {
  chatId: string;
  messages: ShoppingMessage[];
}

function createSession(): StoredSession {
  return { chatId: nanoid(), messages: [] };
}

function loadSession(): StoredSession {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return createSession();
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "chatId" in parsed &&
      typeof parsed.chatId === "string" &&
      "messages" in parsed &&
      Array.isArray(parsed.messages)
    ) {
      return { chatId: parsed.chatId, messages: parsed.messages };
    }
  } catch {
    localStorage.removeItem(SESSION_KEY);
  }
  return createSession();
}

function resetStorage() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(RUN_KEY);
}

export function AgentChat() {
  const [session, setSession] = useState<StoredSession | null>(null);

  useEffect(() => {
    setSession(loadSession());
  }, []);

  if (!session) {
    return <div className="flex-1" aria-busy="true" />;
  }

  return (
    <ChatSession
      key={session.chatId}
      session={session}
      onReset={() => {
        resetStorage();
        setSession(createSession());
      }}
    />
  );
}

function ChatSession({
  session,
  onReset,
}: {
  session: StoredSession;
  onReset: () => void;
}) {

  const transport = useMemo(
    () =>
      new WorkflowChatTransport<ShoppingMessage>({
        api: "/api/chat",
        onChatSendMessage: (response) => {
          const runId = response.headers.get("x-workflow-run-id");
          if (runId) localStorage.setItem(RUN_KEY, runId);
        },
        onChatEnd: () => localStorage.removeItem(RUN_KEY),
        prepareReconnectToStreamRequest: () => {
          const runId = localStorage.getItem(RUN_KEY);
          if (!runId) throw new Error("No active run to resume");
          return { api: `/api/chat/${encodeURIComponent(runId)}/stream` };
        },
      }),
    [],
  );

  const { messages, sendMessage, status, error, stop, regenerate } =
    useChat<ShoppingMessage>({
      id: session.chatId,
      messages: session.messages,
      transport,
      resume: localStorage.getItem(RUN_KEY) !== null,
    });

  const isBusy = status === "submitted" || status === "streaming";
  const replyMissing = status === "ready" && isReplyMissing(messages);

  useEffect(() => {
    const last = messages.at(-1);
    const inFlightReply = isBusy && last?.role === "assistant";
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        chatId: session.chatId,
        messages: inFlightReply ? messages.slice(0, -1) : messages,
      } satisfies StoredSession),
    );
  }, [messages, isBusy, session.chatId]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              title="Ask about our products"
              description="Find products, check details and stock, or start a return."
            />
          ) : (
            messages.map((message, index) => (
              <Message key={message.id} from={message.role}>
                <MessageContent>
                  <ShoppingMessageParts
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
              message="The assistant couldn't complete that request."
              onRetry={() => void regenerate()}
            />
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <ChatComposer
        label="Message the shopping assistant"
        placeholder="Ask the agent"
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
