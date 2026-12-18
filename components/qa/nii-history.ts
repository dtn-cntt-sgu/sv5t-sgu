import type { ChatReply } from "@/lib/rag/types";

export type Turn = {
  id: string;
  question: string;
  reply: Omit<ChatReply, "remaining">;
};

const maxTurns = 3;

function isTurn(turn: Turn) {
  const reply = turn?.reply;
  return (
    typeof turn?.id === "string" &&
    typeof turn.question === "string" &&
    ["faq", "ai", "suggestions"].includes(reply?.kind) &&
    typeof reply.answer === "string" &&
    Array.isArray(reply.sources) &&
    reply.sources.every(
      (faq) =>
        typeof faq?.id === "string" &&
        typeof faq.position === "number" &&
        typeof faq.question === "string" &&
        typeof faq.answer === "string",
    )
  );
}

export function readHistory(key: string, fallback: Turn[] = []): Turn[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const history = JSON.parse(raw);
    return Array.isArray(history)
      ? history.slice(-maxTurns).filter(isTurn)
      : fallback;
  } catch {
    return fallback;
  }
}

export function saveTurn(key: string, current: Turn[], turn: Turn): Turn[] {
  // Another tab may have received a reply while this request was pending.
  const history = [...readHistory(key, current), turn].slice(-maxTurns);
  try {
    localStorage.setItem(key, JSON.stringify(history));
  } catch {
    // Private browsing or a full disk can prevent persistence.
  }
  return history;
}
