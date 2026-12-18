import type { Faq } from "@/lib/domain/qa";

type Topics = Record<string, { version: number; topic: string }>;
export type Match = {
  faq_id: string;
  source_version: number;
  similarity: number;
};

const aliases: Record<string, string> = {
  gpa: "điểm trung bình học tập",
  đrl: "điểm rèn luyện",
  nckh: "nghiên cứu khoa học",
  clb: "câu lạc bộ",
  "năm ngày": "5 ngày",
  "đóng dấu": "mộc",
  "nợ học phần": "nợ môn",
  game: "thể thao điện tử",
};

export function normalize(text: string) {
  return text
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/(?<![\p{L}\d_])sv5t(?![\p{L}\d_])/gu, "sinh viên 5 tốt")
    .replace(/(?<![\p{L}\d_])kí(?![\p{L}\d_])/gu, "ký");
}

export function focus(text: string) {
  return (
    normalize(text)
      .replace(
        /(?<![\p{L}\d_])(?:danh hiệu\s+)?[“"]?sinh viên 5 tốt[”"]?/gu,
        " ",
      )
      .replace(/(?<![\p{L}\d_.,])05(?![\p{L}\d_])/gu, "5")
      .replace(
        /(?<![\p{L}\d_])(gpa|đrl|nckh|clb|năm ngày|đóng dấu|nợ học phần|game)(?![\p{L}\d_])/gu,
        (key) => aliases[key],
      )
      .replace(/\s+/g, " ")
      .trim() || "sinh viên 5 tốt"
  );
}

function tokens(text: string) {
  const words =
    focus(text)
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d")
      .replaceAll(",", ".")
      .match(/\d+\.\d+|\w+/g) ?? [];
  return [...words, ...words.slice(1).map((w, i) => words[i] + "_" + w)];
}

// Same parameters and negative-IDF correction as rank_bm25.BM25Okapi.
function bm25(texts: string[], query: string[]) {
  const df = new Map<string, number>();
  const docs = texts.map((text) => {
    const terms = tokens(text);
    const counts = new Map<string, number>();
    for (const term of terms) counts.set(term, (counts.get(term) ?? 0) + 1);
    for (const term of counts.keys()) df.set(term, (df.get(term) ?? 0) + 1);
    return { counts, length: terms.length };
  });
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length || 1;
  let sum = 0;
  for (const [term, count] of df) {
    const ratio = (docs.length - count + 0.5) / (count + 0.5);
    // With one or two FAQs, all standard IDF values can be non-positive.
    const idf = docs.length < 3 ? Math.log1p(ratio) : Math.log(ratio);
    df.set(term, idf);
    sum += idf;
  }
  const floor = (0.25 * sum) / (df.size || 1);
  return docs.map((doc) =>
    query.reduce((score, term) => {
      const tf = doc.counts.get(term) ?? 0;
      const idf = df.get(term) ?? 0;
      return (
        score +
        ((idf < 0 ? floor : idf) * tf * 2.5) /
          (tf + 1.5 * (0.25 + (0.75 * doc.length) / avg))
      );
    }, 0),
  );
}

export function retrieve(
  query: string,
  faqs: Faq[],
  topics: Topics,
  dense: Match[] = [],
) {
  const terms = tokens(query);
  const questions = bm25(
    faqs.map((f) => {
      const tag = topics[f.id];
      return tag?.version === f.version
        ? tag.topic + ". " + f.question
        : f.question;
    }),
    terms,
  );
  const answers = bm25(
    faqs.map((f) => f.answer),
    terms,
  );
  const vectors = new Map(dense.map((row) => [row.faq_id, row]));
  const rows = faqs.map((faq, i) => {
    const vector = vectors.get(faq.id);
    return {
      faq,
      bm25: questions[i] + 0.25 * answers[i],
      dense: vector?.source_version === faq.version ? vector.similarity : 0,
      score: 0,
    };
  });
  for (const key of ["bm25", "dense"] as const) {
    [...rows]
      .sort((a, b) => b[key] - a[key])
      .slice(0, 10)
      .forEach((r, i) => {
        if (r[key] > 0) r.score += 1 / (11 + i);
      });
  }
  return rows
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((row) => row.faq);
}
