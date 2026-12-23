"use client";

import { ArrowRight, ArrowUp, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, mutation } from "@/lib/client/api";
import type { Profile } from "@/lib/domain/models";
import type { ChatReply } from "@/lib/rag/types";
import { NiiFace } from "./nii-face";
import { readHistory, saveTurn, type Turn } from "./nii-history";
import styles from "./nii.module.css";

function greeting(remaining: number) {
  return remaining === 3
    ? "Chào cậu, tớ có thể giúp gì cho cậu này, nay cậu có 3 lượt hỏi thôi, nên hỏi cụ thể vào nha!"
    : `Chào cậu, hôm nay cậu còn ${remaining} lượt hỏi. Tớ có thể giúp gì cho cậu này?`;
}
const tired =
  "Tớ mệt gồi cậu ơi, huhu 😭. Qua 00:00 giờ, tớ lại có 3 lượt cho cậu nha!";
const prompts = [
  "Tiêu chí Hội nhập tốt gồm những gì?",
  "Nộp hồ sơ như thế nào?",
];
type Balance = { remaining: number; day: string };

const searching = "Tớ đang tìm nè...";
const faqIntro = "Tớ tìm thấy câu này trong FAQ nè!";
const searchDuration = 400;

function useTypedText(text: string, duration: number, animate: boolean) {
  const [length, setLength] = useState(0);

  useEffect(() => {
    if (!animate) return;
    // Keep Vietnamese combining marks and emoji together.
    const segments = Array.from(new Intl.Segmenter("vi").segment(text));
    const start = performance.now();
    let frame: number;
    function tick(now: number) {
      const count = Math.floor(((now - start) / duration) * segments.length);
      setLength(segments[Math.max(0, count)]?.index ?? text.length);
      if (count < segments.length) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, duration, text]);

  return animate ? text.slice(0, length) : text;
}

function Searching() {
  const text = useTypedText(searching, searchDuration, true);
  return <div className={styles.bubble}>{text}</div>;
}

function Reply({ reply, animate }: { reply: Turn["reply"]; animate: boolean }) {
  const intro = reply.kind === "faq" ? faqIntro : "";
  const text = intro + reply.answer;
  const visible = useTypedText(text, Math.min(6000, text.length * 10), animate);
  const done = visible === text;
  return (
    <div className={styles.bubble}>
      {intro && <strong>{visible.slice(0, intro.length)}</strong>}
      <p>{visible.slice(intro.length)}</p>
      {done &&
        reply.sources.map((f) => (
          <details key={f.id}>
            <summary>
              <ChevronRight size={15} aria-hidden />
              FAQ {f.position} - {f.question}
            </summary>
            <p>{f.answer}</p>
          </details>
        ))}
      {done && reply.kind === "suggestions" && (
        <a href="/dashboard/qa#exchange">Hỏi riêng Hội Sinh viên Trường</a>
      )}
    </div>
  );
}

export function RagChatbot({ userId }: { userId: string | null }) {
  const [landingStudent, setLandingStudent] = useState<string | null>();
  const studentId = userId ?? landingStudent;
  const historyKey = studentId ? `sv5t:nii:v1:${studentId}` : null;
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [balance, setBalance] = useState<Balance | null>();
  const [typingId, setTypingId] = useState<string | null>(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const requestId = useRef<string | null>(null);
  const busy = !!pending;
  const exhausted = balance?.remaining === 0;
  const checking = !busy && balance === undefined;
  const welcome =
    !turns.length && !busy && !error && balance && !exhausted
      ? greeting(balance.remaining)
      : null;

  // Keep the landing page static. Resolve the session only if nii is opened.
  useEffect(() => {
    if (!open || userId) return;
    const controller = new AbortController();
    async function checkSession() {
      const profile = await api<Profile>("/users/me", {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      }).catch(() => null);
      if (controller.signal.aborted) return;
      const id =
        profile?.role === "STUDENT" && profile.is_active ? profile.id : null;
      if (id) setTurns(readHistory(`sv5t:nii:v1:${id}`));
      setLandingStudent(id);
    }
    void checkSession();
    return () => controller.abort();
  }, [open, userId]);

  // Only read the balance when opened. The server owns the daily quota.
  useEffect(() => {
    if (!open || busy || !historyKey) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const updated = await api<Balance>("/qa/chat", {
          signal: AbortSignal.timeout(8000),
        });
        if (!active) return;
        setBalance(updated);
        clearTimeout(timer);
        const midnight = Date.parse(updated.day + "T00:00:00+07:00") + 86400000;
        timer = setTimeout(
          refresh,
          Math.max(5000, midnight - Date.now() + 500),
        );
      } catch {
        // The POST still checks the quota if the read failed.
        if (active) setBalance((previous) => previous ?? null);
      }
    }
    void refresh();
    function syncHistory(event: StorageEvent) {
      if (event.key !== historyKey && event.key !== null) return;
      if (historyKey) setTurns(readHistory(historyKey));
      void refresh();
    }
    window.addEventListener("storage", syncHistory);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("storage", syncHistory);
      window.removeEventListener("focus", refresh);
    };
  }, [open, busy, historyKey]);

  useEffect(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (open && log.current && (turns.length || pending || exhausted || error))
      log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pending, open, exhausted, error]);

  function show() {
    if (userId && historyKey) {
      setTurns(readHistory(historyKey, turns));
    } else {
      setLandingStudent(undefined);
      setQuestion("");
      setError("");
      requestId.current = null;
    }
    setBalance(undefined);
    setOpen(true);
  }
  useEffect(() => {
    const container = log.current;
    if (!open || !container || !typingId) return;
    let follow = true;
    function onScroll() {
      if (container)
        follow =
          container.scrollHeight -
            container.scrollTop -
            container.clientHeight <
          32;
    }
    const observer = new ResizeObserver(() => {
      if (follow) container.scrollTop = container.scrollHeight;
    });
    for (const child of container.children) observer.observe(child);
    container.addEventListener("scroll", onScroll);
    return () => {
      observer.disconnect();
      container.removeEventListener("scroll", onScroll);
    };
  }, [open, typingId, pending, turns]);

  function close() {
    setTypingId(null);
    setOpen(false);
    // On mobile the launcher is hidden until the dialog has closed.
    requestAnimationFrame(() =>
      launcher.current?.focus({ preventScroll: true }),
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!historyKey || busy || checking || exhausted || text.length < 3) return;
    setError("");
    setPending(text);
    setQuestion("");
    requestId.current ??= crypto.randomUUID();
    const id = requestId.current;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    setTypingId(animate ? id : null);
    const started = performance.now();
    try {
      const reply = await mutation<ChatReply>("/qa/chat", {
        question: text,
        requestId: id,
      });
      const { kind, answer, sources } = reply;
      // Give the search message time to finish even on a fast FAQ hit.
      const delay = searchDuration + 100 - (performance.now() - started);
      if (animate && delay > 0)
        await new Promise((resolve) => setTimeout(resolve, delay));
      setTurns(
        saveTurn(historyKey, turns, {
          id,
          question: text,
          reply: { kind, answer, sources },
        }),
      );
      setBalance((old) => ({
        remaining: reply.remaining,
        day: old?.day ?? "",
      }));
      requestId.current = null;
    } catch (e) {
      setTypingId(null);
      if (e instanceof ApiError && e.status === 429) {
        setBalance((old) => ({ remaining: 0, day: old?.day ?? "" }));
        requestId.current = null;
      } else {
        setQuestion(text);
        setError(
          e instanceof ApiError
            ? e.message
            : "Tớ mất kết nối rồi, cậu thử lại nha!",
        );
      }
    } finally {
      setPending("");
    }
  }

  return (
    <aside
      className={styles.widget}
      aria-label="Trợ lý nii"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      {open && (
        <section
          id="nii-chat"
          role="dialog"
          aria-label="Trò chuyện với nii"
          className={styles.panel}
          data-guest={!studentId}
        >
          <header className={styles.header}>
            <div className={styles.face}>
              <NiiFace />
            </div>
            <div>
              <h2>hi, i&apos;m nii</h2>
              <p>What is your story ?</p>
            </div>
            <button
              type="button"
              ref={closeButton}
              aria-label="Đóng trò chuyện"
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          {!studentId ? (
            <div className={styles.guest}>
              {studentId === undefined ? (
                <div className={styles.bubble} role="status">
                  Tớ đang kiểm tra đăng nhập…
                </div>
              ) : (
                <>
                  <div className={styles.bubble}>
                    Chào cậu, tớ là nii! Đăng nhập bằng tài khoản sinh viên để
                    hỏi tớ về danh hiệu Sinh viên 5 Tốt nha!
                  </div>
                  <Link href="/login" className={styles.login}>
                    Đăng nhập <ArrowRight size={18} aria-hidden />
                  </Link>
                </>
              )}
            </div>
          ) : (
            <>
              <div
                className={styles.log}
                ref={log}
                role="log"
                aria-label="Tin nhắn"
                aria-live="polite"
                aria-relevant="additions"
              >
                {welcome && <div className={styles.bubble}>{welcome}</div>}
                {welcome && (
                  <div className={styles.prompts}>
                    {prompts.map((prompt) => (
                      <button
                        type="button"
                        key={prompt}
                        onClick={() => {
                          requestId.current = null;
                          setQuestion(prompt);
                          setError("");
                          input.current?.focus();
                        }}
                      >
                        {prompt}
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                )}
                {turns.map((turn) => (
                  <div className={styles.turn} key={turn.id}>
                    <div className={styles.mine}>{turn.question}</div>
                    <Reply reply={turn.reply} animate={typingId === turn.id} />
                  </div>
                ))}
                {pending && (
                  <>
                    <div className={styles.mine}>{pending}</div>
                    {typingId ? (
                      <Searching />
                    ) : (
                      <div className={styles.bubble}>{searching}</div>
                    )}
                  </>
                )}
                {error && !exhausted && (
                  <div className={styles.bubble} role="alert">
                    {error}
                  </div>
                )}
                {exhausted && <div className={styles.bubble}>{tired}</div>}
              </div>
              <form onSubmit={submit} className={styles.composer}>
                <div className={styles.meta}>
                  <span>
                    {balance
                      ? "Còn " + balance.remaining + "/3 lượt hôm nay"
                      : checking
                        ? "Đang kiểm tra lượt hỏi…"
                        : "3 lượt mỗi ngày"}
                  </span>
                </div>
                <div className={styles.entry}>
                  <textarea
                    aria-label="Tin nhắn cho nii"
                    ref={input}
                    rows={1}
                    required
                    minLength={3}
                    maxLength={500}
                    disabled={busy || checking || exhausted}
                    value={question}
                    placeholder={
                      exhausted ? "Hẹn cậu ngày mai nha!" : "Nhắn cho nii…"
                    }
                    onChange={(e) => {
                      setQuestion(e.target.value);
                      requestId.current = null;
                      setError("");
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <button
                    type="submit"
                    aria-label="Gửi câu hỏi"
                    disabled={
                      busy ||
                      checking ||
                      exhausted ||
                      question.trim().length < 3
                    }
                  >
                    <ArrowUp size={20} strokeWidth={2.5} />
                  </button>
                </div>
                <small>
                  nii có thể dùng Gemini. Cậu đừng gửi thông tin cá nhân nhé.
                </small>
              </form>
            </>
          )}
        </section>
      )}
      <button
        ref={launcher}
        type="button"
        className={styles.launcher}
        aria-label={open ? "Thu gọn nii" : "Trò chuyện với nii"}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? "nii-chat" : undefined}
        onClick={() => (open ? close() : show())}
      >
        {open ? <X size={24} /> : <NiiFace idle />}
      </button>
    </aside>
  );
}
