"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  DONE_MESSAGE,
  FlowState,
  Interview,
  applyAnswer,
  createFlowState,
  questionText
} from "@/lib/counselingFlow";

export type ChatRole = "counselor" | "patient";

export interface ChatMessage {
  role: ChatRole;
  text: string;
}

export function buildDialogueTranscript(messages: ChatMessage[]): string {
  return messages
    .map((m) => `${m.role === "counselor" ? "상담원" : "환자"}: ${m.text}`)
    .join("\n");
}

export interface ChatSnapshot {
  messages: ChatMessage[];
  flow: FlowState;
}

interface DialogueChatProps {
  onSiblingCount?: (count: number) => void;
  onMessagesChange?: (messages: ChatMessage[]) => void;
  onSnapshot?: (snapshot: ChatSnapshot) => void;
  restored?: ChatSnapshot | null;
  resetToken?: number;
  onPatientAnswer?: (payload: {
    messages: ChatMessage[];
    siblingCount: number;
    interview: Interview;
  }) => void;
  onReset?: () => void;
}

export default function DialogueChat({
  onSiblingCount,
  onMessagesChange,
  onSnapshot,
  restored,
  resetToken = 0,
  onPatientAnswer,
  onReset
}: DialogueChatProps) {
  const [flow, setFlow] = useState<FlowState>(createFlowState);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "counselor", text: questionText({ id: "sibling_count" }) }
  ]);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    onSnapshot?.({ messages, flow });
  }, [messages, flow, onSnapshot]);

  useEffect(() => {
    if (!restored) return;
    setFlow(restored.flow);
    setMessages(restored.messages);
    setDraft("");
    onSiblingCount?.(restored.flow.interview.siblingCount);
    onMessagesChange?.(restored.messages);
  }, [restored]);

  function appendAnswer(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;

    const nextFlow = applyAnswer(flow, trimmed);
    const nextMessages: ChatMessage[] = [...messages, { role: "patient", text: trimmed }];

    if (flow.step.id !== "done") {
      nextMessages.push({
        role: "counselor",
        text: questionText(nextFlow.step)
      });
    } else if (nextFlow.step.id === "done" && !messages.some((m) => m.text === DONE_MESSAGE)) {
      nextMessages.push({ role: "counselor", text: DONE_MESSAGE });
    }

    setFlow(nextFlow);
    setMessages(nextMessages);
    onSiblingCount?.(nextFlow.interview.siblingCount);
    onMessagesChange?.(nextMessages);
    onPatientAnswer?.({
      messages: nextMessages,
      siblingCount: nextFlow.interview.siblingCount,
      interview: nextFlow.interview
    });
    setDraft("");
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    appendAnswer(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      appendAnswer(draft);
    }
  }

  function resetChat() {
    const initialFlow = createFlowState();
    const initial: ChatMessage[] = [
      { role: "counselor", text: questionText({ id: "sibling_count" }) }
    ];
    setFlow(initialFlow);
    setMessages(initial);
    onSiblingCount?.(0);
    onMessagesChange?.(initial);
    onReset?.();
    setDraft("");
  }

  useEffect(() => {
    if (!resetToken) return;
    resetChat();
    // Reset only when the parent asks, such as after a saved interview is deleted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  return (
    <div className="flex h-full min-h-[28rem] flex-col">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-slate-500">
          조부모~자녀까지, 샘플 문진 순서대로 질문합니다.
        </p>
        <button
          type="button"
          onClick={resetChat}
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          대화 초기화
        </button>
      </div>

      <div
        ref={listRef}
        className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3"
      >
        {messages.map((message, index) => {
          const isCounselor = message.role === "counselor";
          return (
            <div
              key={`${index}-${message.role}`}
              className={`flex ${isCounselor ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                  isCounselor
                    ? "rounded-tl-md bg-white text-slate-800 shadow-sm"
                    : "rounded-tr-md bg-blue-600 text-white"
                }`}
              >
                <div
                  className={`mb-1 text-[11px] font-semibold ${
                    isCounselor ? "text-slate-400" : "text-blue-100"
                  }`}
                >
                  {isCounselor ? "상담원" : "환자"}
                </div>
                {message.text}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={onSubmit} className="mt-3 flex gap-2">
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="답변을 입력하세요. Enter로 전송, Shift+Enter로 줄바꿈"
          className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="rounded-lg bg-slate-800 px-4 text-sm font-medium text-white hover:bg-slate-900 disabled:bg-slate-300"
        >
          전송
        </button>
      </form>
    </div>
  );
}
