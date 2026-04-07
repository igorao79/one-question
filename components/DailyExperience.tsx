"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Timer from "./Timer";

type Stage = "loading" | "question" | "answered" | "error";

function getUserToken(): string {
  if (typeof window === "undefined") return "";
  let token = localStorage.getItem("oq_token");
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem("oq_token", token);
  }
  return token;
}

interface QuestionData {
  id: number;
  question: string;
}

interface PublicAnswer {
  text: string;
  count: number;
}

export default function DailyExperience() {
  const [stage, setStage] = useState<Stage>("loading");
  const [questionData, setQuestionData] = useState<QuestionData | null>(null);
  const [savedAnswer, setSavedAnswer] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [answerRevealed, setAnswerRevealed] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [publicAnswers, setPublicAnswers] = useState<PublicAnswer[]>([]);
  const [loadingAnswers, setLoadingAnswers] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const loadData = useCallback(async () => {
    setStage("loading");
    setRevealed(false);
    try {
      const token = getUserToken();
      const qRes = await fetch("/api/question");
      if (!qRes.ok) throw new Error();
      const q: QuestionData = await qRes.json();
      setQuestionData(q);

      const aRes = await fetch(`/api/answer?token=${token}&questionId=${q.id}`);
      if (!aRes.ok) throw new Error();
      const { answer: existing } = await aRes.json();

      if (existing) {
        setSavedAnswer(existing);
        setStage("answered");
        setTimeout(() => { setRevealed(true); setAnswerRevealed(true); }, 80);
      } else {
        setStage("question");
        setTimeout(() => setRevealed(true), 80);
      }
    } catch {
      setStage("error");
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = textareaRef.current.scrollHeight + "px";
    }
  }, [inputValue]);

  // Close modal on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setModalOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openModal = async () => {
    if (!questionData) return;
    setModalOpen(true);
    setLoadingAnswers(true);
    try {
      const res = await fetch(`/api/answers?questionId=${questionData.id}`);
      const data = await res.json();
      setPublicAnswers(data.answers ?? []);
    } catch {
      setPublicAnswers([]);
    } finally {
      setLoadingAnswers(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || !questionData || isSaving) return;
    setIsSaving(true);
    setErrorMsg("");
    try {
      const token = getUserToken();
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, questionId: questionData.id, answer: inputValue.trim() }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Ошибка");
      }
      setSavedAnswer(inputValue.trim());
      setAnswerRevealed(false);
      setTimeout(() => {
        setStage("answered");
        setTimeout(() => setAnswerRevealed(true), 80);
      }, 300);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Не удалось сохранить");
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  return (
    <>
      <div
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "clamp(2rem, 6vw, 4rem) clamp(1.5rem, 5vw, 3rem)",
          maxWidth: "680px",
          margin: "0 auto",
          width: "100%",
          gap: "clamp(2rem, 5vh, 3.5rem)",
        }}
      >
        {/* Timer */}
        <div
          style={{
            fontFamily: "var(--font-space-mono)",
            fontSize: "clamp(1.4rem, 4vw, 2.2rem)",
            letterSpacing: "0.08em",
            color: "var(--ink-soft)",
            textAlign: "center",
          }}
        >
          <Timer onDayChange={loadData} />
        </div>

        {/* Content */}
        <main
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "clamp(2rem, 4vh, 3rem)",
          }}
        >
          {stage === "loading" && (
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: "var(--border)",
                    animation: `loadDot 1.2s ease-in-out ${i * 0.2}s infinite`,
                  }}
                />
              ))}
            </div>
          )}

          {stage === "error" && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1.5rem" }}>
              <p
                style={{
                  fontFamily: "var(--font-fraunces)",
                  fontSize: "clamp(1.3rem, 3vw, 1.8rem)",
                  fontStyle: "italic",
                  color: "var(--ink)",
                  lineHeight: 1.3,
                  textAlign: "center",
                }}
              >
                Что-то пошло не так.
              </p>
              <button
                onClick={loadData}
                style={{
                  fontFamily: "var(--font-syne)",
                  fontWeight: 600,
                  fontSize: "0.72rem",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "var(--ink-soft)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  textDecoration: "underline",
                  textUnderlineOffset: "4px",
                }}
              >
                Попробовать снова
              </button>
            </div>
          )}

          {(stage === "question" || stage === "answered") && questionData && (
            <>
              {/* Question */}
              <h1
                style={{
                  fontFamily: "var(--font-fraunces)",
                  fontWeight: 300,
                  fontStyle: "italic",
                  fontSize: "clamp(1.6rem, 4vw, 2.8rem)",
                  lineHeight: 1.3,
                  color: "var(--ink)",
                  letterSpacing: "-0.02em",
                  textAlign: "center",
                  opacity: revealed ? 1 : 0,
                  transform: revealed ? "none" : "translateY(14px)",
                  transition: "opacity 0.6s ease, transform 0.6s ease",
                }}
              >
                {questionData.question}
              </h1>

              {/* Answer form */}
              {stage === "question" && (
                <form
                  onSubmit={handleSubmit}
                  style={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "1rem",
                    opacity: revealed ? 1 : 0,
                    transform: revealed ? "none" : "translateY(10px)",
                    transition: "opacity 0.6s ease 0.15s, transform 0.6s ease 0.15s",
                  }}
                >
                  <textarea
                    ref={textareaRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Твой ответ…"
                    rows={1}
                    autoFocus
                    style={{
                      width: "100%",
                      background: "none",
                      border: "none",
                      borderBottom: "1px solid var(--ink)",
                      borderRadius: 0,
                      padding: "0.75rem 0",
                      fontFamily: "var(--font-syne)",
                      fontWeight: 400,
                      fontSize: "clamp(0.95rem, 2vw, 1.1rem)",
                      color: "var(--ink)",
                      lineHeight: 1.65,
                      resize: "none",
                      outline: "none",
                      caretColor: "var(--ink)",
                      overflow: "hidden",
                      textAlign: "center",
                    }}
                    maxLength={2000}
                    spellCheck
                  />

                  {errorMsg && (
                    <p style={{ fontFamily: "var(--font-syne)", fontSize: "0.75rem", color: "var(--ink-soft)", textAlign: "center" }}>
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!inputValue.trim() || isSaving}
                    style={{
                      fontFamily: "var(--font-syne)",
                      fontWeight: 700,
                      fontSize: "0.7rem",
                      letterSpacing: "0.18em",
                      textTransform: "uppercase",
                      color: inputValue.trim() ? "var(--bg)" : "oklch(40% 0 0)",
                      background: inputValue.trim() ? "var(--ink)" : "oklch(28% 0 0)",
                      border: "none",
                      padding: "0.65rem 2rem",
                      cursor: inputValue.trim() && !isSaving ? "pointer" : "not-allowed",
                      transition: "background 0.15s ease",
                      borderRadius: "3px",
                    }}
                    onMouseEnter={(e) => {
                      if (inputValue.trim()) e.currentTarget.style.background = "var(--accent-dim)";
                    }}
                    onMouseLeave={(e) => {
                      if (inputValue.trim()) e.currentTarget.style.background = "var(--ink)";
                    }}
                  >
                    {isSaving ? "…" : "Ответить"}
                  </button>
                </form>
              )}

              {/* Answered state */}
              {stage === "answered" && savedAnswer && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "1.25rem",
                    opacity: answerRevealed ? 1 : 0,
                    transform: answerRevealed ? "none" : "translateY(10px)",
                    transition: "opacity 0.5s ease 0.1s, transform 0.5s ease 0.1s",
                    width: "100%",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--ink-soft)" }} />
                    <span
                      style={{
                        fontFamily: "var(--font-syne)",
                        fontWeight: 600,
                        fontSize: "0.6rem",
                        letterSpacing: "0.2em",
                        textTransform: "uppercase",
                        color: "var(--ink-soft)",
                      }}
                    >
                      Сохранено
                    </span>
                  </div>

                  <p
                    style={{
                      fontFamily: "var(--font-syne)",
                      fontWeight: 400,
                      fontSize: "clamp(0.95rem, 2vw, 1.15rem)",
                      lineHeight: 1.7,
                      color: "var(--ink)",
                      textAlign: "center",
                      maxWidth: "520px",
                    }}
                  >
                    {savedAnswer}
                  </p>
                </div>
              )}

              {/* See others button */}
              {(stage === "question" || stage === "answered") && (
                <button
                  onClick={openModal}
                  style={{
                    fontFamily: "var(--font-syne)",
                    fontWeight: 500,
                    fontSize: "0.9rem",
                    letterSpacing: "0.04em",
                    color: "var(--ink-soft)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "0.25rem 0",
                    textDecoration: "underline",
                    textUnderlineOffset: "4px",
                    textDecorationColor: "var(--border)",
                    transition: "color 0.15s ease",
                    marginTop: "-0.5rem",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = "var(--ink)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = "var(--ink-soft)"; }}
                >
                  смотреть ответы других
                </button>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "oklch(0% 0 0 / 0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1.5rem",
            zIndex: 50,
            animation: "fadeIn 0.2s ease",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "oklch(18% 0 0)",
              border: "1px solid oklch(35% 0 0)",
              borderRadius: "4px",
              width: "100%",
              maxWidth: "480px",
              maxHeight: "80dvh",
              display: "flex",
              flexDirection: "column",
              animation: "slideUp 0.25s ease",
            }}
          >
            {/* Modal header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "1.25rem 1.5rem",
                borderBottom: "1px solid oklch(35% 0 0)",
              }}
            >
              <span
                style={{
                  fontFamily: "var(--font-syne)",
                  fontWeight: 700,
                  fontSize: "0.65rem",
                  letterSpacing: "0.2em",
                  textTransform: "uppercase",
                  color: "var(--ink-soft)",
                }}
              >
                Ответы сегодня
              </span>
              <button
                onClick={() => setModalOpen(false)}
                style={{
                  fontFamily: "var(--font-space-mono)",
                  fontSize: "1rem",
                  color: "var(--ink-soft)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  lineHeight: 1,
                  padding: "0.1rem 0.25rem",
                }}
              >
                ×
              </button>
            </div>

            {/* Modal body */}
            <div style={{ overflowY: "auto", padding: "1.25rem 1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              {loadingAnswers && (
                <div style={{ display: "flex", gap: "6px", justifyContent: "center", padding: "1rem 0" }}>
                  {[0, 1, 2].map((i) => (
                    <div key={i} style={{ width: "5px", height: "5px", borderRadius: "50%", background: "var(--ink)", animation: `loadDot 1.2s ease-in-out ${i * 0.2}s infinite` }} />
                  ))}
                </div>
              )}

              {!loadingAnswers && publicAnswers.length === 0 && (
                <p style={{ fontFamily: "var(--font-syne)", fontSize: "0.85rem", color: "var(--ink-soft)", textAlign: "center", padding: "1rem 0" }}>
                  Пока никто не ответил
                </p>
              )}

              {!loadingAnswers && publicAnswers.map((a, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.75rem",
                    animation: `fadeIn 0.3s ease ${i * 0.05}s both`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-space-mono)",
                      fontSize: "0.6rem",
                      color: "var(--ink)",
                      marginTop: "0.2rem",
                      flexShrink: 0,
                      userSelect: "none",
                    }}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p
                    style={{
                      fontFamily: "var(--font-syne)",
                      fontWeight: 400,
                      fontSize: "0.88rem",
                      lineHeight: 1.6,
                      color: "var(--ink)",
                      flex: 1,
                    }}
                  >
                    {a.text}
                  </p>
                  {a.count > 1 && (
                    <span
                      style={{
                        fontFamily: "var(--font-space-mono)",
                        fontSize: "0.6rem",
                        color: "var(--ink-soft)",
                        background: "var(--border)",
                        padding: "0.15rem 0.4rem",
                        borderRadius: "2px",
                        flexShrink: 0,
                        marginTop: "0.15rem",
                      }}
                    >
                      ×{a.count}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes loadDot {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.3; }
          40% { transform: scale(1); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        textarea::placeholder {
          color: oklch(38% 0 0);
          font-style: italic;
          text-align: center;
        }
      `}</style>
    </>
  );
}
