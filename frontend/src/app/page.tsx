"use client";

import { CSSProperties, FormEvent, PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";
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
        <span className="max-w-full truncate text-[1.05rem] font-bold leading-snug text-[#1c2430]">{session.title}</span>
      ) : null}
      <span className="text-[0.8rem] font-normal leading-snug text-[#5b6675]">{when}</span>
    </span>
  );
}

const FONT_SIZES = [
  { px: 18, label: "보통" },
  { px: 20, label: "크게" },
  { px: 22, label: "아주 크게" }
];
const FONT_SIZE_KEY = "gntcs-font-size";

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
  const [chartError, setChartError] = useState<string | null>(null);
  const deletedNote = useRef<string | null>(null);
  const [panelWidth, setPanelWidth] = useState<number | null>(null);
  const [fontSize, setFontSize] = useState(FONT_SIZES[0].px);
  const panelRef = useRef<HTMLElement | null>(null);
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
    const saved = Number(window.localStorage.getItem(FONT_SIZE_KEY));
    if (FONT_SIZES.some((option) => option.px === saved)) setFontSize(saved);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontSize}px`;
  }, [fontSize]);

  const changeFontSize = (px: number) => {
    setFontSize(px);
    window.localStorage.setItem(FONT_SIZE_KEY, String(px));
  };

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
      setChartError("문진 질문에 한 가지 이상 답해 주세요.");
      return;
    }

    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setChartError(null);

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
        setChartError(data.detail || "가계도를 그리지 못했습니다. 다시 시도해 주세요.");
      }
    } catch (err) {
      if (id !== requestId.current) return;
      console.error("API Error:", err);
      setChartError("서버에 연결하지 못해 가계도를 그리지 못했습니다. 잠시 후 ‘가계도 다시 그리기’를 눌러 주세요.");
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
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "서버에 연결하지 못해 저장하지 못했습니다.");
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
    setChartError(null);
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
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "서버에 연결하지 못해 불러오지 못했습니다.");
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
      // Shown after the chat reset that follows a deletion.
      deletedNote.current = `${label} 저장본을 삭제했습니다.`;
      await refreshSessions();
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "서버에 연결하지 못해 삭제하지 못했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  const onResizeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const startWidth = panelRef.current?.getBoundingClientRect().width || panelWidth || 720;
    resizeDrag.current = { startX: event.clientX, startWidth };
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
    <div className="min-h-screen">
      <header className="border-b-4 border-[#1d4f91] bg-white">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <h1 className="text-2xl font-bold text-[#163d72]">가족력 가계도 문진</h1>
            <p className="text-[#4a5565]">질문에 차례로 답하시면 우리 가족 가계도가 자동으로 그려집니다.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#save-section"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("save-section")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="btn-neutral btn-sm"
            >
              저장·불러오기
            </a>
            <div className="flex items-center gap-3" role="group" aria-label="글자 크기">
              <span className="font-bold">글자 크기</span>
              <div className="flex rounded-xl border-2 border-[#1d4f91]">
                {FONT_SIZES.map((option) => (
                  <button
                    key={option.px}
                    type="button"
                    aria-pressed={fontSize === option.px}
                    onClick={() => changeFontSize(option.px)}
                    className={`min-h-[2.6rem] px-3.5 font-bold first:rounded-l-[0.6rem] last:rounded-r-[0.6rem] ${
                      fontSize === option.px ? "bg-[#1d4f91] text-white" : "bg-white text-[#1d4f91] hover:bg-[#eaf1fa]"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="app-layout mx-auto w-full max-w-[1800px] p-4 sm:px-6">
        <section className="card app-chat min-w-0">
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
              setChartError(null);
              setLoading(false);
            }}
            onReset={() => {
              requestId.current += 1;
              setSaveNote(deletedNote.current);
              deletedNote.current = null;
              setMessages([]);
              setSiblingCount(0);
              setInterview(null);
              setDataset([]);
              setSaveTitle("");
              setTitleInvalid(false);
              setError(null);
              setChartError(null);
              setLoading(false);
            }}
          />
        </section>

        <section id="save-section" className="card app-save min-w-0 scroll-mt-4 space-y-5">
          <h2 className="text-xl font-bold">저장하고 불러오기</h2>

          {error ? (
            <p className="rounded-xl border-2 border-[#b42318] bg-[#fdecea] px-4 py-3 font-bold text-[#b42318]" role="alert">
              {error}
            </p>
          ) : saveNote ? (
            <p className="rounded-xl border-2 border-[#1f7a4d] bg-[#e8f5ee] px-4 py-3 font-bold text-[#17603c]" role="status">
              {saveNote}
            </p>
          ) : null}

          <div>
            <label htmlFor="save-title" className={`field-label ${titleInvalid ? "!text-[#b42318]" : ""}`}>
              저장 제목
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id="save-title"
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
                className={`field min-w-[12rem] flex-1 ${
                  titleInvalid ? "!border-[#b42318] ring-4 ring-[#f8c9c4]" : ""
                }`}
              />
              <button type="button" onClick={() => void saveProgress()} disabled={saving} className="btn-secondary">
                {saving ? "저장 중..." : "중간 저장"}
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#d5dbe3] pt-5">
            <div>
              <span className="field-label">저장된 문진</span>
              <div ref={sessionMenuRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={sessionMenuOpen}
                  onClick={() => setSessionMenuOpen((open) => !open)}
                  className="field flex items-center justify-between text-left"
                >
                  {selectedSession ? (
                    <SessionOption
                      session={sessions.find((session) => session.id === selectedSession)}
                      fallback={selectedSession}
                    />
                  ) : (
                    <span className="text-[#4a5565]">저장된 문진 선택</span>
                  )}
                  <svg className="ml-2 shrink-0" width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 8l5 5 5-5" />
                  </svg>
                </button>
                {sessionMenuOpen ? (
                  <div
                    role="listbox"
                    aria-label="저장된 문진 선택"
                    className="absolute bottom-full z-20 mb-1 max-h-72 w-full overflow-y-auto rounded-xl border-2 border-[#9aa5b4] bg-white shadow-lg"
                  >
                    {sessions.length === 0 ? (
                      <p className="px-4 py-3 text-[#4a5565]">저장된 문진이 없습니다.</p>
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
                            className={`flex w-full flex-col items-start border-b border-[#e3e7ec] px-4 py-3 text-left last:border-b-0 ${
                              selected ? "bg-[#eaf1fa]" : "hover:bg-[#f2f4f7]"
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
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => void loadProgress()} disabled={!selectedSession} className="btn-secondary flex-1">
                불러오기
              </button>
              <button
                type="button"
                onClick={() => void deleteProgress()}
                disabled={!selectedSession || deleting}
                className="btn-danger flex-1"
              >
                {deleting ? "삭제 중..." : "삭제"}
              </button>
            </div>
          </div>
        </section>

      <section
        ref={panelRef}
        className="card app-chart relative min-w-0"
        style={{ "--panel-width": panelWidth ? `${panelWidth}px` : "52vw" } as CSSProperties}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="가계도 영역 너비 조절"
          title="끌어서 너비 조절"
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeUp}
          className="app-resize group absolute inset-y-0 -left-6 z-10 w-6 cursor-col-resize touch-none items-center justify-center"
        >
          <span className="h-16 w-1.5 rounded-full bg-[#9aa5b4] group-hover:bg-[#1d4f91]" />
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">우리 가족 가계도</h2>
          <form onSubmit={handleSubmit}>
            <button
              type="submit"
              disabled={loading || !messages.some((m) => m.role === "patient")}
              className="btn-neutral btn-sm"
            >
              {loading ? "그리는 중..." : "가계도 다시 그리기"}
            </button>
          </form>
        </div>
        {chartError ? (
          <p className="mb-4 rounded-xl border-2 border-[#b42318] bg-[#fdecea] px-4 py-3 font-bold text-[#b42318]" role="alert">
            {chartError}
          </p>
        ) : null}
        {loading && dataset.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl bg-[#f5f7fa] text-[#4a5565]">
            가계도를 그리고 있습니다...
          </div>
        ) : dataset.length > 0 ? (
          <PedigreeCanvas dataset={dataset} />
        ) : (
          <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#c5cdd8] bg-[#f5f7fa] p-6 text-center">
            <p className="text-lg font-bold">아직 가계도가 없습니다</p>
            <p className="text-[#4a5565]">첫 질문에 답하시면 이곳에 가계도가 나타납니다.</p>
          </div>
        )}
      </section>
      </main>
    </div>
  );
}
