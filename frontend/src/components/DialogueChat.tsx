"use client";

import { useEffect, useRef, useState } from "react";
import AnswerInput, { PreviousAnswer } from "@/components/AnswerInput";
import {
  DONE_MESSAGE,
  FlowState,
  Interview,
  StructuredAnswer,
  answerSpec,
  answerValues,
  applyAnswer,
  createFlowState,
  questionText,
  replayAnswers
} from "@/lib/counselingFlow";

export type ChatRole = "counselor" | "patient";

export interface ChatMessage {
  role: ChatRole;
  text: string;
  answer?: StructuredAnswer;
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
  onBack?: (payload: { messages: ChatMessage[]; interview: Interview }) => void;
  onReset?: () => void;
}

export default function DialogueChat({
  onSiblingCount,
  onMessagesChange,
  onSnapshot,
  restored,
  resetToken = 0,
  onPatientAnswer,
  onBack,
  onReset
}: DialogueChatProps) {
  const [flow, setFlow] = useState<FlowState>(createFlowState);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "counselor", text: questionText({ id: "sibling_count" }) }
  ]);
  const [inputKey, setInputKey] = useState(0);
  const [previous, setPrevious] = useState<PreviousAnswer | undefined>();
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
    setPrevious(undefined);
    setInputKey((key) => key + 1);
    onSiblingCount?.(restored.flow.interview.siblingCount);
    onMessagesChange?.(restored.messages);
  }, [restored]);

  function appendAnswer(text: string, structured?: StructuredAnswer) {
    const trimmed = text.trim();
    if (!trimmed) return;

    const nextFlow = applyAnswer(flow, trimmed, structured);
    const nextMessages: ChatMessage[] = [
      ...messages,
      structured ? { role: "patient", text: trimmed, answer: structured } : { role: "patient", text: trimmed }
    ];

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
    setPrevious(undefined);
    setInputKey((key) => key + 1);
  }

  let lastAnswerIndex = messages.length - 1;
  while (lastAnswerIndex >= 0 && messages[lastAnswerIndex].role !== "patient") lastAnswerIndex -= 1;

  function goBack() {
    if (lastAnswerIndex < 0) return;
    const lastAnswer = messages[lastAnswerIndex];
    const prevMessages = messages.slice(0, lastAnswerIndex);
    const prevFlow = replayAnswers(prevMessages.filter((m) => m.role === "patient"));

    setFlow(prevFlow);
    setMessages(prevMessages);
    setPrevious({ text: lastAnswer.text, values: answerValues(flow.interview, prevFlow.step) });
    setInputKey((key) => key + 1);
    onSiblingCount?.(prevFlow.interview.siblingCount);
    onMessagesChange?.(prevMessages);
    onBack?.({ messages: prevMessages, interview: prevFlow.interview });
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
    setPrevious(undefined);
    setInputKey((key) => key + 1);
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

      <AnswerInput
        key={inputKey}
        spec={answerSpec(flow.step)}
        allowDigits={flow.step.id === "done"}
        previous={previous}
        onSubmit={appendAnswer}
      />
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={goBack}
          disabled={lastAnswerIndex < 0}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:border-slate-200 disabled:text-slate-300 disabled:hover:bg-transparent"
        >
          ← 이전 질문
        </button>
        {previous ? (
          <span className="text-xs text-slate-500" role="status">
            답변을 수정한 뒤 다시 전송해 주세요.
          </span>
        ) : null}
      </div>
    </div>
  );
}
