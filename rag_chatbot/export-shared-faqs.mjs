import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const outputDirectory = dirname(fileURLToPath(import.meta.url));
const outputPath = join(outputDirectory, "shared-faqs.md");
const pageSize = 500;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  throw new Error("Missing environment variable: NEXT_PUBLIC_SUPABASE_URL");
}
if (!supabaseKey) {
  throw new Error(
    "Missing environment variable: SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)",
  );
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function cleanText(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function escapeMarkdown(value) {
  return cleanText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}\[\]()#+\-.!|~])/g, "\\$1");
}

function renderAnswer(value) {
  const lines = cleanText(value).trim().split("\n");
  return lines
    .map((line) => (line.trim() ? `> ${escapeMarkdown(line)}` : ">"))
    .join("\n");
}

async function readAllFaqs() {
  const rows = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("qa_faqs")
      .select("id, question, answer, position, version, updated_at")
      .order("position", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`Could not read public.qa_faqs: ${error.message}`);
    }

    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  return rows;
}

function renderMarkdown(faqs) {
  const exportedAt = new Date().toISOString();
  const sections = faqs.map((faq) => {
    const question = escapeMarkdown(cleanText(faq.question).replace(/\s+/g, " ").trim());
    return [
      `<!-- faq_id: ${faq.id}; position: ${faq.position}; version: ${faq.version}; updated_at: ${faq.updated_at} -->`,
      `**Câu hỏi:** ${question}`,
      "",
      "**Trả lời:**",
      "",
      renderAnswer(faq.answer),
    ].join("\n");
  });
  const faqBody = sections.length
    ? sections.join("\n\n")
    : "> Hiện chưa có câu hỏi thường gặp nào.";

  return [
    "---",
    "source: public.qa_faqs",
    'visibility: "Tất cả sinh viên đã đăng nhập"',
    `faq_count: ${faqs.length}`,
    `exported_at: "${exportedAt}"`,
    "---",
    "",
    "# Hỏi đáp chung",
    "",
    "Snapshot từ danh sách câu hỏi thường gặp dùng chung trên cổng SV5T. Chủ tịch Hội Sinh viên quản lý nội dung này trong trang Hỏi đáp.",
    "",
    faqBody,
    "",
  ].join("\n");
}

const faqs = await readAllFaqs();
const markdown = renderMarkdown(faqs);
const tempPath = join(outputDirectory, `.shared-faqs-${randomUUID()}.tmp`);

try {
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(tempPath, markdown, { encoding: "utf8", flag: "wx" });
  await rename(tempPath, outputPath);
} catch (error) {
  await rm(tempPath, { force: true });
  throw error;
}

console.log(`Exported ${faqs.length} shared FAQ(s) to ${outputPath}`);
