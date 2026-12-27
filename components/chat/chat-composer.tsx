"use client";

import type { ChatStatus } from "ai";
import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Button } from "@/components/ui/button";

export function ChatComposer({
  label,
  placeholder,
  suggestions,
  hasMessages,
  status,
  onSend,
  onStop,
  onReset,
}: {
  label: string;
  placeholder: string;
  suggestions: string[];
  hasMessages: boolean;
  status: ChatStatus;
  onSend: (text: string) => void;
  onStop: () => void;
  onReset: () => void;
}) {
  const [input, setInput] = useState("");
  const isBusy = status === "submitted" || status === "streaming";

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    onSend(trimmed);
    setInput("");
  };

  return (
    <div className="flex flex-col gap-2 border-t p-3">
      {!hasMessages && (
        <Suggestions>
          {suggestions.map((suggestion) => (
            <Suggestion key={suggestion} suggestion={suggestion} onClick={send} />
          ))}
        </Suggestions>
      )}
      <PromptInput onSubmit={(message) => send(message.text ?? "")}>
        <PromptInputBody>
          <PromptInputTextarea
            value={input}
            onChange={(event) => setInput(event.currentTarget.value)}
            placeholder={placeholder}
            aria-label={label}
          />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools>
            {hasMessages && (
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
            onStop={onStop}
            disabled={!isBusy && !input.trim()}
          />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}
