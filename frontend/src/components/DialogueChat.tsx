"use client";

import { useEffect, useRef, useState } from "react";
import AnswerInput, { PreviousAnswer } from "@/components/AnswerInput";
import {
  DONE_MESSAGE,
  STAGES,
  stageIndex,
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
    const list = listRef.current;
    if (!list) return;
    const toBottom = () => {
      // Grow the box when a long question or large text would not fit.
      const current = list.querySelector<HTMLElement>("[data-current]");
      list.style.minHeight = current ? `max(8rem, calc(${current.offsetHeight}px + 2rem + 4px))` : "";
      list.scrollTop = list.scrollHeight;
    };
    toBottom();
    // Keep the current question in view when the text size or window changes.
    const observer = new ResizeObserver(toBottom);
    observer.observe(list);
    const current = list.querySelector("[data-current]");
    if (current) observer.observe(current);
    return () => observer.disconnect();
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

  const stage = stageIndex(flow.step);
  const hasAnswer = lastAnswerIndex >= 0;
  let currentIndex = messages.length - 1;
  while (currentIndex >= 0 && messages[currentIndex].role !== "counselor") currentIndex -= 1;

  function confirmReset() {
    if (hasAnswer && !window.confirm("지금까지 입력한 답변을 모두 지우고 처음부터 다시 시작할까요?")) return;
    resetChat();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">문진하기</h2>
        <button type="button" onClick={confirmReset} disabled={!hasAnswer} className="btn-neutral btn-sm">
          처음부터 다시
        </button>
      </div>

      <div>
        <p className="mb-2 font-bold text-[#1d4f91]" aria-live="polite">
          {stage < STAGES.length
            ? `${STAGES.length}단계 중 ${stage + 1}단계 (${STAGES[stage]})`
            : "문진을 모두 마쳤습니다"}
        </p>
        <ol className="grid grid-cols-5 gap-1.5" aria-label="문진 진행 단계">
          {STAGES.map((name, i) => (
            <li key={name} aria-current={i === stage ? "step" : undefined}>
              <span className={`block h-2 rounded-full ${i <= stage ? "bg-[#1d4f91]" : "bg-[#d5dbe3]"}`} />
              <span
                className={`mt-1 hidden text-center text-[0.8rem] leading-tight sm:block ${
                  i === stage ? "font-bold text-[#1d4f91]" : "text-[#4a5565]"
                }`}
              >
                {name}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div
        ref={listRef}
        role="log"
        aria-label="문진 대화 내용"
        tabIndex={0}
        className="max-h-[clamp(11rem,30vh,20rem)] min-h-[8rem] space-y-3 overflow-y-auto rounded-xl border border-[#c5cdd8] bg-[#f5f7fa] p-4"
      >
        {messages.map((message, index) => {
          const isCounselor = message.role === "counselor";
          const isCurrent = index === currentIndex;
          return (
            <div key={`${index}-${message.role}`} data-current={isCurrent || undefined} className={`flex ${isCounselor ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-4 py-3 ${
                  isCurrent
                    ? "rounded-tl-sm border-2 border-[#1d4f91] bg-white text-[1.1rem] font-bold"
                    : isCounselor
                      ? "rounded-tl-sm border border-[#d5dbe3] bg-white text-[#3a4452]"
                      : "rounded-tr-sm bg-[#1d4f91] text-white"
                }`}
              >
                <div
                  className={`mb-0.5 text-[0.8rem] font-bold ${
                    isCurrent ? "text-[#1d4f91]" : isCounselor ? "text-[#5b6675]" : "text-[#dbe7f7]"
                  }`}
                >
                  {isCurrent ? (stage < STAGES.length ? "현재 질문" : "안내") : isCounselor ? "질문" : "내 답변"}
                </div>
                {message.text}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl bg-[#eaf1fa] p-4">
        {previous ? (
          <p className="mb-3 font-bold text-[#163d72]" role="status">
            이전 질문으로 돌아왔습니다. 답변을 고친 뒤 다시 진행해 주세요.
          </p>
        ) : null}
        <AnswerInput
          key={inputKey}
          spec={answerSpec(flow.step)}
          allowDigits={flow.step.id === "done"}
          previous={previous}
          onSubmit={appendAnswer}
          onBack={hasAnswer ? goBack : undefined}
        />
      </div>
    </div>
  );
}
