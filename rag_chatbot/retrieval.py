"""Lập chỉ mục trong RAM và kết hợp thứ hạng E5 với BM25."""
import numpy as np
from rank_bm25 import BM25Okapi

# Giữ các import cũ để notebook thử nghiệm và benchmark vẫn dùng được.
from rag_chatbot.embeddings import Encoder, MODELS
from rag_chatbot.faq_data import FAQ, SNAPSHOT, load_faqs
from rag_chatbot.preprocessing import focus, normalize, terms, with_topic


def rank(scores):
    return np.argsort(-scores, kind="stable")


def hybrid(dense, lexical):
    # Reciprocal rank fusion, top 10 per channel. Zero lexical overlap casts no vote.
    fused = np.zeros_like(dense)
    for scores in (dense, lexical):
        indices = rank(scores)[:, :10]
        votes = 1 / (10 + np.arange(1, indices.shape[1] + 1))
        rows = np.arange(len(scores))[:, None]
        fused[rows, indices] += votes * (scores[rows, indices] > 0)
    return fused


class Index:
    def __init__(self, faqs, encoder=None, full=False, *, focused=False):
        self.faqs = faqs
        self.encoder = encoder
        self.prepare = focus if focused else normalize
        questions = [self.prepare(with_topic(f) if focused else f.question) for f in faqs]
        self.bm25 = BM25Okapi([terms(q) for q in questions])
        self.answers = BM25Okapi([terms(focus(f.answer)) for f in faqs]) if focused else None
        if encoder:
            texts = [f"Câu hỏi: {q}\nTrả lời: {f.answer}" if full else q
                     for q, f in zip(questions, faqs)]
            self.vectors = encoder.encode(texts, "full" if full else "question")

    def lexical(self, queries):
        tokens = [terms(self.prepare(q)) for q in queries]
        scores = np.stack([self.bm25.get_scores(t) for t in tokens])
        if self.answers:
            scores += 0.25 * np.stack([self.answers.get_scores(t) for t in tokens])
        return scores

    def search_batch(self, queries, k=3, *, fuse=False):
        """Một đường tìm kiếm chung cho câu đơn và cả bộ đánh giá."""
        if k < 1:
            raise ValueError("k phải dương")
        if self.encoder:
            vectors = self.encoder.encode([self.prepare(q) for q in queries])
            scores = vectors @ self.vectors.T
            if fuse:
                scores = hybrid(scores, self.lexical(queries))
        else:
            scores = self.lexical(queries)
        return [
            [(self.faqs[i], float(row[i])) for i in order[:k] if row[i] > 0]
            for row, order in zip(scores, rank(scores))
        ]

    def search(self, query, k=3, *, fuse=False):
        return self.search_batch([query], k, fuse=fuse)[0]


def suggest(index, query, *, fuse=False):
    """Only auto-answer a unique direct match. Otherwise let the user choose."""
    key = normalize(query)
    if not any(c.isalnum() for c in key):
        return "no_match", []
    direct = [f for f in index.faqs if normalize(f.question) == key]
    if len(direct) == 1:
        return "exact", direct
    hits = index.search(query, fuse=fuse)
    return ("choose" if hits else "no_match"), [f for f, _ in hits]
