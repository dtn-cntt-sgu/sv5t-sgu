import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const userId = randomUUID();
const faq = {
  id: randomUUID(),
  version: 1,
  position: 1,
  question: "Hội nhập gồm những phần nào?",
  answer: "Gồm ba phần.",
};
const env = {
  NEXT_PUBLIC_RAG_ENABLED: "true",
  GEMINI_API_KEY: "test",
  RAG_GEMINI_DAILY_LIMIT: "10",
};
const read = (name) =>
  JSON.parse(readFileSync("rag_chatbot/" + name + ".json"));
const imports = {
  "server-only": {},
  zod: require("zod"),
  "@/rag_chatbot/topics.json": read("topics"),
  "@/rag_chatbot/gemini.json": read("gemini"),
};
function compile(file, deps, fetch) {
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", "process", "fetch", code)(
    (id) => deps[id],
    mod,
    mod.exports,
    { env },
    fetch,
  );
  return mod.exports;
}
const retrieval = compile("lib/rag/retrieval.ts", imports);

function setup({
  role = true,
  turn = "ok",
  stale = false,
  generated,
  limited = false,
  used = 0,
} = {}) {
  const calls = [];
  const db = {
    rpc: async (name, args) => {
      calls.push(name);
      if (name === "rag_allow_generation") return { data: !limited };
      assert.equal(args.p_user, userId);
      return { data: { status: turn, remaining: 2, day: "2026-12-18" } };
    },
    from: (name) => {
      if (name === "rag_daily_usage") {
        calls.push(name);
        const filters = {};
        return {
          select(fields) {
            assert.equal(fields, "requests");
            return this;
          },
          eq(key, value) {
            filters[key] = value;
            return this;
          },
          maybeSingle() {
            const today = new Date(Date.now() + 7 * 3600000)
              .toISOString()
              .slice(0, 10);
            assert.deepEqual(filters, { user_id: userId, local_day: today });
            return {
              data: used
                ? { requests: Array.from({ length: used }, () => randomUUID()) }
                : null,
            };
          },
        };
      }
      assert.equal(name, "qa_faqs");
      return {
        select: () => ({
          order: () => ({ order: () => ({ data: [faq] }) }),
          in: () => ({ data: stale ? [] : [faq] }),
        }),
      };
    },
  };
  const gemini = compile("lib/rag/gemini.ts", imports, async (url, init) => {
    calls.push("generate");
    assert.equal(init.headers["x-goog-api-key"], "test");
    if (!generated) return Response.json({}, { status: 429 });
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(generated) }] },
        },
      ],
    });
  });
  const route = compile("app/api/v1/qa/chat/route.ts", {
    ...imports,
    "@/lib/rag/retrieval": retrieval,
    "@/lib/rag/embeddings": {},
    "@/lib/rag/gemini": gemini,
    "@/lib/auth/require-user": {
      requireUser: async (roles) => {
        assert.deepEqual(roles, ["STUDENT"]);
        if (!role) throw new Error("auth");
        return { id: userId };
      },
    },
    "@/lib/supabase/server": { createClient: () => db },
    "@/lib/supabase/admin": { createAdminClient: () => db },
    "@/lib/api/response": {
      ok: (data, options) => Response.json({ data }, options),
      apiError: () => Response.json({}, { status: 403 }),
    },
  });
  return {
    calls,
    get: route.GET,
    post: (question = "Các yêu cầu về hội nhập là gì?") =>
      route.POST({ json: async () => ({ requestId: randomUUID(), question }) }),
  };
}

test("opening nii only reads the student's remaining turns for the Vietnam day", async () => {
  const denied = setup({ role: false });
  assert.equal((await denied.get()).status, 403);
  assert.deepEqual(denied.calls, []);
  for (const used of [0, 1, 2, 3]) {
    const { get, calls } = setup({ used });
    const response = await get();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal((await response.json()).data.remaining, 3 - used);
    assert.deepEqual(calls, ["rag_daily_usage"]);
  }
});

test("authentication and validation precede reservation", async () => {
  const denied = setup({ role: false });
  assert.equal((await denied.post()).status, 403);
  assert.deepEqual(denied.calls, []);
  const invalid = setup();
  assert.equal((await invalid.post("MSSV 123456789")).status, 422);
  assert.deepEqual(invalid.calls, []);
});
test("limit and duplicate requests do not generate", async () => {
  for (const [turn, status] of [
    ["limit", 429],
    ["duplicate", 409],
  ]) {
    const { post, calls } = setup({ turn });
    assert.equal((await post()).status, status);
    assert.deepEqual(calls, ["rag_reserve"]);
  }
});
test("exact FAQ skips Gemini and stale sources release the turn", async () => {
  const exact = setup();
  const response = await exact.post(faq.question);
  assert.equal((await response.json()).data.kind, "faq");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(exact.calls, ["rag_reserve"]);
  const stale = setup({ stale: true });
  assert.equal((await stale.post(faq.question)).status, 503);
  assert.deepEqual(stale.calls, ["rag_reserve", "rag_release"]);
});
test("Gemini requires known sources and supported figures, otherwise show suggestions", async () => {
  const good = { status: "answered", sourceIds: [faq.id], answer: faq.answer };
  for (const [opts, kind] of [
    [{ generated: good }, "ai"],
    [{ generated: { ...good, sourceIds: [randomUUID()] } }, "suggestions"],
    [{ generated: { ...good, answer: "Đạt 95 điểm" } }, "suggestions"],
    [{ limited: true }, "suggestions"],
    [{}, "suggestions"],
  ]) {
    const { post, calls } = setup(opts);
    const { data } = await (await post()).json();
    assert.equal(data.kind, kind);
    assert.equal(data.remaining, 2);
    assert.equal(calls.includes("generate"), !opts.limited);
  }
});
