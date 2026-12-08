"use client";

import { FormEvent, useRef, useState } from "react";
import PedigreeCanvas from "@/components/PedigreeCanvas";
import DialogueChat, {
  ChatMessage,
  buildDialogueTranscript
} from "@/components/DialogueChat";
import type { Interview } from "@/lib/counselingFlow";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [siblingCount, setSiblingCount] = useState<number>(0);
  const [interview, setInterview] = useState<Interview | null>(null);
  const [dataset, setDataset] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const generatePedigree = async (
    nextMessages: ChatMessage[],
    count: number,
    nextInterview?: Interview | null
  ) => {
    const hasPatientReply = nextMessages.some((m) => m.role === "patient");
    const dialogue = buildDialogueTranscript(nextMessages);
    if (!hasPatientReply) {
      setError("상담 질문에 한 가지 이상 답해 주세요.");
      return;
    }

    const id = ++requestId.current;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/pedigree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dialogue,
          sibling_count: count,
          interview: nextInterview ?? interview
        })
      });
      const data = await res.json().catch(() => ({}));
      if (id !== requestId.current) return;
      if (!res.ok) {
        const detail =
          typeof data.detail === "string"
            ? data.detail
            : "가계도 생성에 실패했습니다.";
        setError(detail);
        return;
      }
      if (data.status === "success") {
        setDataset(data.dataset);
      } else {
        setError(data.detail || "가계도 생성에 실패했습니다.");
      }
    } catch (err) {
      if (id !== requestId.current) return;
      console.error("API Error:", err);
      setError("백엔드에 연결하지 못했습니다. FastAPI 서버를 확인해 주세요.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await generatePedigree(messages, siblingCount, interview);
  };

  return (
    <main className="min-h-screen bg-slate-100 p-8">
      <div className="mx-auto max-w-6xl grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-800">1. 문진 대화</h2>
          <DialogueChat
            onSiblingCount={setSiblingCount}
            onMessagesChange={setMessages}
            onPatientAnswer={({ messages: nextMessages, siblingCount: count, interview: nextInterview }) => {
              setMessages(nextMessages);
              setSiblingCount(count);
              setInterview(nextInterview);
              void generatePedigree(nextMessages, count, nextInterview);
            }}
            onReset={() => {
              requestId.current += 1;
              setMessages([]);
              setSiblingCount(0);
              setInterview(null);
              setDataset([]);
              setError(null);
              setLoading(false);
            }}
          />

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-100 pt-4">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-slate-700">
                형제자매 수
              </span>
              <input
                type="number"
                min="0"
                className="w-full rounded-lg border p-2 text-sm"
                value={siblingCount}
                onChange={(e) => setSiblingCount(Number(e.target.value))}
              />
              <span className="mt-1 block text-xs text-slate-400">
                첫 질문에 답하면 가계도가 바로 그려지고, 문진이 진행될수록 범위가 채워집니다.
              </span>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-3 font-bold text-white transition hover:bg-blue-700 disabled:bg-slate-400"
            >
              {loading ? "AI 가계도 데이터 분석 중..." : "가계도 다시 생성"}
            </button>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-800 mb-4">2. 유전 가계도 시각화</h2>
          {loading && dataset.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-sm text-slate-500">
              가계도를 생성하는 중입니다...
            </div>
          ) : dataset.length > 0 ? (
            <div className="relative">
              {loading ? (
                <div className="absolute right-2 top-2 z-10 rounded-full bg-blue-600 px-3 py-1 text-xs font-medium text-white">
                  갱신 중...
                </div>
              ) : null}
              <PedigreeCanvas dataset={dataset} />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-sm text-slate-400">
              첫 질문(형제/자매 수)에 답하면 가계도가 바로 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
