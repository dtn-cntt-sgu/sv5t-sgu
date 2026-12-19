import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, ok } from "@/lib/api/response";
import { normalize, focus, retrieve } from "@/lib/rag/retrieval";
import { embedQuery } from "@/lib/rag/embeddings";
import { geminiSettings, generate } from "@/lib/rag/gemini";
import type { ChatReply } from "@/lib/rag/types";
import type { Faq } from "@/lib/domain/qa";
import topics from "@/rag_chatbot/topics.json";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "Cache-Control": "private, no-store" };
const schema = z
  .object({
    requestId: z.uuid(),
    question: z
      .string()
      .trim()
      .min(3)
      .max(500)
      .regex(/[\p{L}\p{N}]/u),
  })
  .strict();
const fields = "id,question,answer,position,version";

function failure(status: number, message: string) {
  return Response.json({ error: { message } }, { status, headers });
}

async function rankQuestion(
  db: Awaited<ReturnType<typeof createClient>>,
  question: string,
  faqs: Faq[],
) {
  if (process.env.RAG_E5_ENABLED === "true") {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const vector = await Promise.race([
        embedQuery(focus(question)),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), 6500);
        }),
      ]);
      const { data, error } = await db
        .rpc("rag_match_faq", { p_embedding: JSON.stringify(vector) })
        .abortSignal(AbortSignal.timeout(2000));
      if (!error && data?.length) return retrieve(question, faqs, topics, data);
    } catch {
      console.warn("[rag] E5 unavailable, using BM25");
    } finally {
      clearTimeout(timer);
    }
  }
  return retrieve(question, faqs, topics);
}

export async function GET() {
  if (process.env.NEXT_PUBLIC_RAG_ENABLED !== "true")
    return failure(404, "nii chưa được bật.");
  try {
    const { id } = await requireUser(["STUDENT"]);
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date());
    const { data, error } = await createAdminClient()
      .from("rag_daily_usage")
      .select("requests")
      .eq("user_id", id)
      .eq("local_day", day)
      .maybeSingle();
    if (error) return failure(503, "Tớ chưa kiểm tra được lượt hỏi của cậu.");
    return ok(
      { remaining: 3 - (data?.requests.length ?? 0), day },
      { headers },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_RAG_ENABLED !== "true")
    return failure(404, "nii chưa được bật.");
  try {
    const { id } = await requireUser(["STUDENT"]);
    const input = schema.safeParse(await request.json().catch(() => null));
    if (!input.success) return failure(422, "Cậu nhập từ 3 đến 500 ký tự nhé!");
    const { requestId, question } = input.data;
    if (
      /@|\d(?:[\s.-]*\d){6,}|\b(?:mssv|cccd|sđt)\b|hồ sơ của (?:em|tôi|mình)/iu.test(
        question,
      )
    )
      return failure(
        422,
        "Cậu bỏ thông tin cá nhân hoặc chuyển sang mục hỏi riêng nhé!",
      );
    const db = await createClient();
    const admin = createAdminClient();
    const args = { p_user: id, p_request: requestId };
    const { data: turn, error } = await admin.rpc("rag_reserve", args);
    if (error || !turn)
      return failure(
        503,
        "Tớ chưa kiểm tra được lượt hỏi, cậu thử lại sau nhé!",
      );
    if (turn.status === "limit")
      return failure(
        429,
        "Tớ mệt gồi cậu ơi huhu 😭 Qua 0 giờ tớ lại có 3 lượt cho cậu nha!",
      );
    if (turn.status === "duplicate")
      return failure(409, "Tớ nhận được câu này rồi, cậu chờ chút nha!");
    if (turn.status !== "ok")
      return failure(503, "Chưa kiểm tra được lượt hỏi.");
    try {
      const { data, error } = await db
        .from("qa_faqs")
        .select(fields)
        .order("position")
        .order("id");
      if (error || !data?.length) throw new Error("FAQ unavailable");
      const original: Faq[] = data;
      const exact = original.filter(
        (f) => normalize(f.question) === normalize(question),
      );
      const sources =
        exact.length === 1 ? exact : await rankQuestion(db, question, original);
      let result: ChatReply = {
        kind: exact.length === 1 ? "faq" : "suggestions",
        answer:
          exact.length === 1
            ? exact[0].answer
            : "Tớ chưa tìm được câu trả lời chắc chắn. Cậu xem các FAQ bên dưới hoặc hỏi riêng Hội Sinh viên Trường nha!",
        sources,
        remaining: turn.remaining,
      };
      const settings = geminiSettings();
      if (settings && result.kind !== "faq" && sources.length) {
        const generated = await generate(
          question,
          sources,
          settings,
          async () => {
            const { data: callNumber, error } = await admin.rpc(
              "rag_reserve_generation",
              {
                p_max: settings.limit,
              },
            );
            return !error && Number.isSafeInteger(callNumber) && callNumber > 0
              ? callNumber
              : null;
          },
        ).catch(() => null);
        if (generated) result = { ...result, ...generated, kind: "ai" };
      }
      if (result.sources.length) {
        const fresh = await db
          .from("qa_faqs")
          .select("id,version")
          .in(
            "id",
            result.sources.map((f) => f.id),
          );
        if (
          fresh.error ||
          result.sources.some(
            (f) =>
              !fresh.data?.some(
                (row) => row.id === f.id && row.version === f.version,
              ),
          )
        )
          throw new Error("FAQ changed");
      }
      return ok(result, { headers });
    } catch {
      const refund = await admin.rpc("rag_release", {
        ...args,
        p_day: turn.day,
      });
      if (refund.error) console.error("[rag] release failed", requestId);
      return failure(503, "Tớ chưa đọc được FAQ. Cậu thử lại sau nhé!");
    }
  } catch (error) {
    return apiError(error);
  }
}
