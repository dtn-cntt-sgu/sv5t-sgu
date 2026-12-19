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
  RAG_GEMINI_DAILY_LIMIT: "1000",
};
const read = (name) =>
  JSON.parse(readFileSync("rag_chatbot/" + name + ".json"));
const imports = {
  "server-only": {},
  zod: require("zod"),
  "@/rag_chatbot/topics.json": read("topics"),
  "@/rag_chatbot/gemini.json": read("gemini"),
};
function compile(file, deps, fetch, config = env) {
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
    { env: config },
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
  backup,
  statuses = [],
  budget = Infinity,
  counter = { calls: 0 },
} = {}) {
  const calls = [];
  const keys = [];
  const limits = [];
  const db = {
    rpc: async (name, args) => {
      calls.push(name);
      if (name === "rag_reserve_generation") {
        limits.push(args.p_max);
        if (limited || counter.calls >= Math.min(budget, args.p_max))
          return { data: null };
        return { data: ++counter.calls };
      }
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
  const gemini = compile(
    "lib/rag/gemini.ts",
    imports,
    async (url, init) => {
      calls.push("generate");
      keys.push(init.headers["x-goog-api-key"]);
      const status = statuses[keys.length - 1];
      if (status && status !== 200) return Response.json({}, { status });
      if (!generated) return Response.json({}, { status: 429 });
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: JSON.stringify(generated) }] },
          },
        ],
      });
    },
    { ...env, GEMINI_API_KEY_2: backup },
  );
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
    keys,
    limits,
    get: route.GET,
    post: (question = "Các yêu cầu về hội nhập là gì?") =>
      route.POST({ json: async () => ({ requestId: randomUUID(), question }) }),
  };
}

test("Gemini alternates across workers and FAQ answers do not advance the counter", async () => {
  const generated = {
    status: "answered",
    sourceIds: [faq.id],
    answer: faq.answer,
  };
  const counter = { calls: 0 };
  const worker = () => setup({ generated, backup: "second", counter });
  const a = worker();
  const b = worker();
  await a.post();
  await a.post(faq.question);
  await b.post();
  await a.post();
  await a.post();
  assert.deepEqual(a.keys, ["test", "test", "second"]);
  assert.deepEqual(b.keys, ["second"]);
  assert.equal(counter.calls, 4);
  const cold = worker();
  await Promise.all(Array.from({ length: 6 }, () => cold.post()));
  assert.deepEqual(cold.keys, [
    "test",
    "second",
    "test",
    "second",
    "test",
    "second",
  ]);
});

test("an even call can retry on the first project, then skip the throttled second project", async () => {
  const ctx = setup({
    generated: { status: "answered", sourceIds: [faq.id], answer: faq.answer },
    backup: "second",
    counter: { calls: 1 },
    statuses: [429, 200, 200],
  });
  assert.equal((await (await ctx.post()).json()).data.kind, "ai");
  assert.equal((await (await ctx.post()).json()).data.kind, "ai");
  assert.deepEqual(ctx.keys, ["second", "test", "test"]);
  assert.deepEqual(ctx.limits, [1000, 1000, 1000]);
  assert.equal(ctx.calls.filter((name) => name === "rag_reserve").length, 2);
});

test("Gemini project failover respects the shared budget and one student turn", async () => {
  const generated = {
    status: "answered",
    sourceIds: [faq.id],
    answer: faq.answer,
  };
  const cases = [
    { statuses: [200], keys: ["test"], kind: "ai" },
    { statuses: [429, 200], keys: ["test", "second"], kind: "ai" },
    { statuses: [429, 429], keys: ["test", "second"], kind: "suggestions" },
    { statuses: [429], budget: 1, keys: ["test"], kind: "suggestions" },
    { statuses: [403], keys: ["test"], kind: "suggestions" },
    { statuses: [429], backup: "test", keys: ["test"], kind: "suggestions" },
    { statuses: [429], backup: "", keys: ["test"], kind: "suggestions" },
  ];
  for (const { keys, kind, ...opts } of cases) {
    const ctx = setup({ generated, backup: "second", ...opts });
    const { data } = await (await ctx.post()).json();
    assert.equal(data.kind, kind);
    assert.equal(data.remaining, 2);
    assert.equal(ctx.calls.filter((name) => name === "rag_reserve").length, 1);
    assert.deepEqual(ctx.keys, keys);
    assert.deepEqual(
      ctx.limits,
      Array(opts.budget === 1 ? 2 : keys.length).fill(1000),
    );
  }
});

test("a warm worker skips projects in cooldown without spending more calls", async () => {
  const ctx = setup({ backup: "second", statuses: [429, 429] });
  await ctx.post();
  const { data } = await (await ctx.post()).json();
  assert.equal(data.kind, "suggestions");
  assert.deepEqual(ctx.keys, ["test", "second"]);
  assert.deepEqual(ctx.limits, [1000, 1000]);
});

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
