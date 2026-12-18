import type { Faq } from "@/lib/domain/qa";

export type ChatReply = {
  kind: "faq" | "ai" | "suggestions";
  answer: string;
  sources: Faq[];
  remaining: number;
};
