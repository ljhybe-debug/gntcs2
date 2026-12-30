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
  title?: string;
}

function formatSavedAt(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

function sessionLabel(session: SavedSession) {
  const when = formatSavedAt(session.saved_at) || session.id;
  return session.title ? `${session.title} · ${when}` : when;
}

function SessionOption({ session, fallback }: { session?: SavedSession; fallback: string }) {
  const when = session ? formatSavedAt(session.saved_at) || session.id : fallback;
  return (
    <span className="flex min-w-0 flex-col items-start">
      {session?.title ? (
        <span className="truncate text-base font-bold text-slate-800">{session.title}</span>
      ) : null}
      <span className="text-[11px] font-normal leading-4 text-slate-500">{when}</span>
    </span>
  );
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
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [restored, setRestored] = useState<ChatSnapshot | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [saveTitle, setSaveTitle] = useState("");
  const [titleInvalid, setTitleInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [chatResetToken, setChatResetToken] = useState(0);
  const [panelWidth, setPanelWidth] = useState(720);
  const requestId = useRef(0);
  const resizeDrag = useRef<{ startX: number; startWidth: number } | null>(null);
  const snapRef = useRef<ChatSnapshot | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const sessionMenuRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!sessionMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!sessionMenuRef.current?.contains(event.target as Node)) {
        setSessionMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSessionMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sessionMenuOpen]);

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
    const title = saveTitle.trim();
    if (!title) {
      setTitleInvalid(true);
      setError("저장 제목을 입력해 주세요.");
      titleInputRef.current?.focus();
      return;
    }
    setTitleInvalid(false);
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
          dataset,
          title
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "저장에 실패했습니다.");
      setSaveNote(`${data.title} 저장본을 ${formatSavedAt(data.saved_at)}에 저장했습니다.`);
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
      setSaveTitle(data.title || "");
      setTitleInvalid(false);
      setSaveNote(`${data.title || formatSavedAt(data.saved_at)} 저장본을 불러왔습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "불러오기에 실패했습니다.");
    }
  };

  const deleteProgress = async () => {
    if (!selectedSession) {
      setError("삭제할 저장본을 선택해 주세요.");
      return;
    }
    const selected = sessions.find((session) => session.id === selectedSession);
    const label = selected ? sessionLabel(selected) : selectedSession;
    if (!window.confirm(`${label} 저장본을 삭제할까요?`)) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/session/${selectedSession}`, {
        method: "DELETE"
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "삭제에 실패했습니다.");
      setSelectedSession("");
      setSessionMenuOpen(false);
      setSaveTitle("");
      setTitleInvalid(false);
      setRestored(null);
      setChatResetToken((token) => token + 1);
      setSaveNote(`${label} 저장본을 삭제했습니다.`);
      await refreshSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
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
            resetToken={chatResetToken}
            onSiblingCount={setSiblingCount}
            onMessagesChange={setMessages}
            onPatientAnswer={({ messages: nextMessages, siblingCount: count, interview: nextInterview }) => {
              setMessages(nextMessages);
              setSiblingCount(count);
              setInterview(nextInterview);
              void generatePedigree(nextMessages, count, nextInterview);
            }}
            onBack={({ messages: prevMessages, interview: prevInterview }) => {
              setMessages(prevMessages);
              setSiblingCount(prevInterview.siblingCount);
              if (prevMessages.some((m) => m.role === "patient")) {
                setInterview(prevInterview);
                void generatePedigree(prevMessages, prevInterview.siblingCount, prevInterview);
                return;
              }
              requestId.current += 1;
              setInterview(null);
              setDataset([]);
              setError(null);
              setLoading(false);
            }}
            onReset={() => {
              requestId.current += 1;
              setMessages([]);
              setSiblingCount(0);
              setInterview(null);
              setDataset([]);
              setSaveTitle("");
              setTitleInvalid(false);
              setError(null);
              setLoading(false);
            }}
          />

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <label className="block">
              <span className={`mb-1 block text-sm font-semibold ${titleInvalid ? "text-red-600" : "text-slate-700"}`}>
                저장 제목
              </span>
              <input
                ref={titleInputRef}
                type="text"
                maxLength={80}
                value={saveTitle}
                onChange={(e) => {
                  setSaveTitle(e.target.value);
                  if (e.target.value.trim()) {
                    setTitleInvalid(false);
                    setError((prev) => (prev === "저장 제목을 입력해 주세요." ? null : prev));
                  }
                }}
                placeholder="예: 김OO 가족력 문진"
                aria-invalid={titleInvalid}
                className={`w-full rounded-lg border p-2 text-sm outline-none ${
                  titleInvalid
                    ? "border-red-500 ring-2 ring-red-200 focus:border-red-500 focus:ring-red-200"
                    : "border-slate-300 focus:border-slate-400"
                }`}
              />
            </label>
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
              <button
                type="button"
                onClick={() => void deleteProgress()}
                disabled={!selectedSession || deleting}
                className="flex-1 rounded-lg border border-red-200 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:border-slate-200 disabled:text-slate-300"
              >
                {deleting ? "삭제 중..." : "삭제"}
              </button>
            </div>
            <div ref={sessionMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={sessionMenuOpen}
                onClick={() => setSessionMenuOpen((open) => !open)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-left"
              >
                {selectedSession ? (
                  <SessionOption
                    session={sessions.find((session) => session.id === selectedSession)}
                    fallback={selectedSession}
                  />
                ) : (
                  <span className="text-sm font-normal text-slate-500">저장된 문진 선택</span>
                )}
                <span className="ml-2 text-xs text-slate-400" aria-hidden="true">
                  ▾
                </span>
              </button>
              {sessionMenuOpen ? (
                <div
                  role="listbox"
                  aria-label="저장된 문진 선택"
                  className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md"
                >
                  {sessions.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-slate-400">저장된 문진이 없습니다.</p>
                  ) : (
                    sessions.map((session) => {
                      const selected = session.id === selectedSession;
                      return (
                        <button
                          key={session.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setSelectedSession(session.id);
                            setSessionMenuOpen(false);
                          }}
                          className={`flex w-full flex-col items-start px-3 py-2 text-left ${
                            selected ? "bg-slate-100" : "hover:bg-slate-50"
                          }`}
                        >
                          <SessionOption session={session} fallback={session.id} />
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
            {saveNote ? <p className="text-xs text-slate-500">{saveNote}</p> : null}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-100 pt-4">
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
