import "server-only";
import type { Faq } from "@/lib/domain/qa";
import config from "@/rag_chatbot/gemini.json";
import { z } from "zod";

const output = z.object({
  status: z.literal("answered"),
  answer: z.string().trim().min(1).max(3000),
  sourceIds: z.array(z.string().uuid()).min(1).max(3),
});

function numbers(text: string) {
  return (text.match(/\d+(?:[.,]\d+)?%?/g) ?? []).map((n) =>
    n.replace(",", ".").replace(/^0+(?=\d)/, ""),
  );
}

export function geminiSettings() {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL ?? config.model;
  const limit = Number(process.env.RAG_GEMINI_DAILY_LIMIT ?? 0);
  if (
    !key ||
    !/^gemini-[a-z0-9.-]+$/.test(model) ||
    !Number.isSafeInteger(limit) ||
    limit <= 0
  )
    return null;
  return { key, model, limit: Math.min(limit, 1500) };
}

export async function generate(
  question: string,
  faqs: Faq[],
  settings: NonNullable<ReturnType<typeof geminiSettings>>,
) {
  const sources = faqs.map(({ id, question, answer }) => ({
    id,
    question,
    answer,
  }));
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      settings.model +
      ":generateContent",
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: config.instruction }] },
        contents: [
          {
            role: "user",
            parts: [{ text: JSON.stringify({ question, sources }) }],
          },
        ],
        generationConfig: config.generationConfig,
      }),
    },
  );
  if (!response.ok) return null;
  const candidate = (await response.json()).candidates?.[0];
  if (candidate?.finishReason !== "STOP") return null;
  const raw = candidate.content.parts
    .filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text: string }) => p.text)
    .join("");
  const result = output.safeParse(JSON.parse(raw));
  if (!result.success) return null;
  const { sourceIds, answer } = result.data;
  const cited = faqs.filter((f) => sourceIds.includes(f.id));
  if (cited.length !== sourceIds.length) return null;
  const allowed = new Set(cited.flatMap((f) => numbers(f.answer)));
  if (numbers(answer).some((n) => !allowed.has(n))) return null;
  return { answer, sources: cited };
}
