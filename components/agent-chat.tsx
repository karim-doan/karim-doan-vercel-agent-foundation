"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { nanoid } from "nanoid";
import { useEffect, useMemo, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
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
import { ShoppingMessageParts } from "@/components/shopping/message-parts";
import { ToolError, ToolLoading } from "@/components/chat/tool-states";
import { Button } from "@/components/ui/button";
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
  const [input, setInput] = useState("");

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
            <div className="space-y-2">
              <ToolError message="The assistant couldn't complete that request." />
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

      <div className="flex flex-col gap-2 border-t p-3">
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
              placeholder="Ask the agent"
              aria-label="Message the shopping assistant"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  aria-label="Start a new chat"
                >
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
