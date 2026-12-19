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
  const key =
    process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY_1?.trim();
  const backup = process.env.GEMINI_API_KEY_2?.trim();
  const model = process.env.GEMINI_MODEL ?? config.model;
  const limit = Number(process.env.RAG_GEMINI_DAILY_LIMIT ?? 0);
  if (
    !key ||
    !/^gemini-[a-z0-9.-]+$/.test(model) ||
    !Number.isSafeInteger(limit) ||
    limit <= 0
  )
    return null;
  const keys = backup && backup !== key ? [key, backup] : [key];
  return { keys, model, limit: Math.min(limit, 1500) };
}

// Per warm worker only. Supabase enforces the shared daily cap across workers.
const retryAfter = [0, 0];

export async function generate(
  question: string,
  faqs: Faq[],
  settings: NonNullable<ReturnType<typeof geminiSettings>>,
  reserveCall: () => Promise<boolean>,
) {
  const sources = faqs.map(({ id, question, answer }) => ({
    id,
    question,
    answer,
  }));
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: config.instruction }] },
    contents: [
      {
        role: "user",
        parts: [{ text: JSON.stringify({ question, sources }) }],
      },
    ],
    generationConfig: config.generationConfig,
  });
  // Both projects share one timeout and one student turn. Retry only on quota.
  const signal = AbortSignal.timeout(10000);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${settings.model}:generateContent`;
  for (const [index, key] of settings.keys.entries()) {
    if (retryAfter[index] > Date.now()) continue;
    if (signal.aborted || !(await reserveCall())) return null;
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body,
    });
    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      retryAfter[index] =
        Date.now() +
        (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000;
      await response.body?.cancel();
      continue;
    }
    return response.ok ? parseAnswer(response, faqs) : null;
  }
  return null;
}

async function parseAnswer(response: Response, faqs: Faq[]) {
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
