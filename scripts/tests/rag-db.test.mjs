import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

test("RAG migration, quotas, permissions and FAQ freshness", async (t) => {
  const db = new PGlite({ extensions: { vector } });
  t.after(() => db.close());
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema extensions;
 grant usage on schema extensions to authenticated;
 create table public.users(id uuid primary key);
 create table public.qa_faqs(id uuid primary key, position int, version int);
 alter table public.qa_faqs enable row level security;
 grant select on public.qa_faqs to authenticated;
 create policy fixture on public.qa_faqs for select using(position>0);
 `);
  await db.exec(
    readFileSync("supabase/migrations/202612180025_rag_faq.sql", "utf8"),
  );
  const user = randomUUID(),
    faq = randomUUID(),
    hidden = randomUUID();
  const v = JSON.stringify(Array(384).fill(1));
  await db.query("insert into users values ($1)", [user]);
  await db.query("insert into qa_faqs values ($1,1,1),($2,0,1)", [faq, hidden]);
  for (const id of [faq, hidden])
    await db.query(
      "insert into rag_faq_vectors values ($1,1,'multilingual-e5-small:faq-v1','hash',$2)",
      [id, v],
    );
  await db.exec("set role authenticated");
  const matches = async () =>
    (await db.query("select * from rag_match_faq($1)", [v])).rows;
  assert.deepEqual(
    (await matches()).map((x) => x.faq_id),
    [faq],
  );
  await assert.rejects(
    db.query("select rag_reserve($1,$2)", [user, randomUUID()]),
    /permission denied/,
  );
  await db.exec(
    "reset role; update qa_faqs set version=2; set role authenticated",
  );
  assert.equal((await matches()).length, 0);
  await db.exec("reset role; delete from qa_faqs; set role service_role");
  assert.equal(
    (await db.query("select * from rag_faq_vectors")).rows.length,
    0,
  );
  const reserve = async (id) =>
    (await db.query("select rag_reserve($1,$2) as result", [user, id])).rows[0]
      .result;
  const ids = Array.from({ length: 10 }, () => randomUUID());
  const results = await Promise.all(ids.map(reserve));
  assert.equal(results.filter((x) => x.status === "ok").length, 3);
  assert.equal(results.filter((x) => x.status === "limit").length, 7);
  assert.equal((await reserve(ids[0])).status, "duplicate");
  await db.query("select rag_release($1,$2,$3)", [
    user,
    ids[0],
    results[0].day,
  ]);
  assert.equal((await reserve(randomUUID())).remaining, 0);
  assert.equal(
    (await db.query("select rag_allow_generation(1) ok")).rows[0].ok,
    true,
  );
  assert.equal(
    (await db.query("select rag_allow_generation(1) ok")).rows[0].ok,
    false,
  );
});
