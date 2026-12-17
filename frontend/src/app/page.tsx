"use client";

import { FormEvent, PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";
import PedigreeCanvas from "@/components/PedigreeCanvas";
import DialogueChat, {
  ChatMessage,
  ChatSnapshot,
  buildDialogueTranscript
} from "@/components/DialogueChat";
import type { Interview } from "@/lib/counselingFlow";

interface SavedSession {
  id: string;
  saved_at?: string;
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [siblingCount, setSiblingCount] = useState<number>(0);
  const [interview, setInterview] = useState<Interview | null>(null);
  const [dataset, setDataset] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [selectedSession, setSelectedSession] = useState("");
  const [restored, setRestored] = useState<ChatSnapshot | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [panelWidth, setPanelWidth] = useState(720);
  const requestId = useRef(0);
  const resizeDrag = useRef<{ startX: number; startWidth: number } | null>(null);
  const snapRef = useRef<ChatSnapshot | null>(null);
  const rememberSnapshot = useCallback((snapshot: ChatSnapshot) => {
    snapRef.current = snapshot;
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const res = await fetch("http://127.0.0.1:8000/api/session");
      const data = await res.json();
      if (data.status === "success") setSessions(data.sessions || []);
    } catch {
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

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
      const res = await fetch("http://127.0.0.1:8000/api/pedigree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dialogue,
          sibling_count: count,
          interview: nextInterview ?? interview
        })
      });
      const data = await res.json();
      if (id !== requestId.current) return;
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

  const saveProgress = async () => {
    const snap = snapRef.current;
    if (!snap || !snap.messages.some((m) => m.role === "patient")) {
      setError("저장할 답변이 없습니다.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("http://127.0.0.1:8000/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: snap.messages,
          flow: snap.flow,
          sibling_count: snap.flow.interview.siblingCount,
          dataset
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "저장에 실패했습니다.");
      setSaveNote(`${data.saved_at}에 저장했습니다.`);
      setSelectedSession(data.id);
      await refreshSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const loadProgress = async () => {
    if (!selectedSession) {
      setError("불러올 저장본을 선택해 주세요.");
      return;
    }
    setError(null);
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/session/${selectedSession}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "불러오기에 실패했습니다.");
      const snap: ChatSnapshot = { messages: data.messages, flow: data.flow };
      setRestored(snap);
      setMessages(data.messages || []);
      setSiblingCount(data.sibling_count || data.flow?.interview?.siblingCount || 0);
      setInterview(data.flow?.interview || null);
      setDataset(Array.isArray(data.dataset) ? data.dataset : []);
      setSaveNote(`${data.saved_at} 저장본을 불러왔습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "불러오기에 실패했습니다.");
    }
  };

  const onResizeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    resizeDrag.current = { startX: event.clientX, startWidth: panelWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onResizeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeDrag.current) return;
    const next = resizeDrag.current.startWidth + (resizeDrag.current.startX - event.clientX);
    setPanelWidth(Math.min(1600, Math.max(420, next)));
  };

  const onResizeUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    resizeDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 p-8">
      <div
        className="mx-auto grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(22rem,1fr)_auto]"
        style={{ maxWidth: panelWidth + 560 }}
      >
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-800">1. 문진 대화</h2>
          <DialogueChat
            onSnapshot={rememberSnapshot}
            restored={restored}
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

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void saveProgress()}
                disabled={saving}
                className="flex-1 rounded-lg bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:bg-slate-400"
              >
                {saving ? "저장 중..." : "중간 저장"}
              </button>
              <button
                type="button"
                onClick={() => void loadProgress()}
                disabled={!selectedSession}
                className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
              >
                불러오기
              </button>
            </div>
            <select
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="w-full rounded-lg border p-2 text-sm"
            >
              <option value="">저장된 문진 선택</option>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.saved_at || session.id}
                </option>
              ))}
            </select>
            {saveNote ? <p className="text-xs text-slate-500">{saveNote}</p> : null}
          </div>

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

        <div
          className="relative min-w-0 max-w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          style={{ width: panelWidth }}
        >
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="가계도 영역 너비 조절"
            title="끌어서 너비 조절"
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeUp}
            className="absolute inset-y-0 -left-2 z-10 hidden w-3 cursor-col-resize touch-none items-center justify-center lg:flex"
          >
            <span className="h-12 w-1 rounded-full bg-slate-300" />
          </div>
          <h2 className="mb-4 text-xl font-bold text-slate-800">2. 유전 가계도 시각화</h2>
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
