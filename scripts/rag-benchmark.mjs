// Run with Node 22+ using --experimental-strip-types. Read the Python fixture from stdin.
import { readFileSync } from "node:fs";
import { embedQuery } from "../lib/rag/embeddings.ts";
import { focus, retrieve } from "../lib/rag/retrieval.ts";
const { faqs, vectors, suites } = JSON.parse(readFileSync(0, "utf8"));
const topics = JSON.parse(
  readFileSync(new URL("../rag_chatbot/topics.json", import.meta.url)),
);
for (const [title, samples] of Object.entries(suites)) {
  const times = [];
  let correct = 0,
    hits = 0;
  for (const [query, expected] of samples) {
    const start = performance.now();
    const vector = await embedQuery(focus(query));
    const dense = faqs.map((f, i) => ({
      faq_id: f.id,
      source_version: f.version,
      similarity: vectors[i].reduce((s, v, j) => s + v * vector[j], 0),
    }));
    const found = retrieve(query, faqs, topics, dense);
    times.push(performance.now() - start);
    if (found[0]?.position === expected) correct++;
    if (found.some((f) => f.position === expected)) hits++;
  }
  const firstMs = Math.round(times[0]);
  times.sort((a, b) => a - b);
  console.log(title, {
    n: samples.length,
    correct,
    hits,
    firstMs,
    p95: times[Math.floor(times.length * 0.95)].toFixed(2),
  });
}
