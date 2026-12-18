import tempfile
import unittest
from dataclasses import replace
from unittest.mock import patch

from rag_chatbot.generation import GEMINI_MODEL, answer, numbers, validate
from pathlib import Path

import numpy as np

from rag_chatbot.benchmark import PROBES, check_labels
from rag_chatbot.challenge import UNSUPPORTED
from rag_chatbot.retrieval import Index, SNAPSHOT, focus, hybrid, load_faqs, suggest, terms, with_topic
from rag_chatbot.pipeline_test.testset import eval_set, evaluate_search


class FAQTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.faqs = load_faqs()
        cls.index = Index(cls.faqs, focused=True)

    def test_labels(self):
        check_labels(self.faqs)
        self.assertEqual(len(eval_set), 147)
        with self.assertRaises(ValueError):
            check_labels(self.faqs[:-1])

    def test_export(self):
        self.assertIn("(eSports)", self.faqs[30].question)
        self.assertIn("3.4/4.0", self.faqs[7].answer)
        raw = SNAPSHOT.read_text(encoding="utf-8")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "test.md"
            path.write_text(raw.replace("Câu hỏi 1:", "Câu hỏi:").replace(
                "Trả lời 1:", "Trả lời:"), encoding="utf-8")
            self.assertEqual(load_faqs(path), self.faqs)
            for bad in (raw.replace("faq_count: 49", "faq_count: 50"),
                        raw.replace("Trả lời 1:", "Trả lời 3:"),
                        raw.replace(self.faqs[0].id, self.faqs[1].id)):
                path.write_text(bad, encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_faqs(path)

    def test_normalization(self):
        self.assertEqual(focus("GPA khi đăng kí SV5T"), "điểm trung bình học tập khi đăng ký")
        self.assertEqual(terms("điểm 3,2"), terms("diem 3.2"))
        self.assertIn("3.05", focus("GPA 3.05"))
        self.assertIn("tiêu biểu", focus("SV5T tiêu biểu"))
        self.assertIn("Thể lực tốt", with_topic(self.faqs[28]))
        changed = replace(self.faqs[28], version=500)
        self.assertEqual(with_topic(changed), changed.question)

    def test_ranking(self):
        for q, label in zip(PROBES, (2, 38, 10)):
            self.assertEqual(self.index.search(q)[0][0].position, label)
        result = evaluate_search(lambda q, k: [f.position for f, _ in self.index.search(q, k)])
        self.assertGreaterEqual(result["hit_rate_at_k"], 0.97)

    def test_batch_and_single(self):
        for query, hits in zip(PROBES, self.index.search_batch(PROBES)):
            self.assertEqual(hits, self.index.search(query))

    def test_grounded_answer(self):
        hits = self.index.search(PROBES[1])
        faq = hits[1][0]
        self.assertIn("FAQ gợi ý", answer(PROBES[1], hits))
        self.assertIn(faq.answer, answer(PROBES[1], hits, selected=faq.position))
        self.assertIn("FAQ trùng khớp", answer(faq.question, hits))
        self.assertNotIn(faq.answer, answer("???", hits))
        with self.assertRaises(ValueError):
            answer(PROBES[1], hits, selected=500)

    def test_draft_guard(self):
        self.assertEqual(numbers("01 câu, 3,2 điểm"), numbers("1 câu, 3.2 điểm"))
        self.assertNotEqual(numbers("90"), numbers("90%"))
        hits = self.index.search(PROBES[1])
        with patch("rag_chatbot.generation.draft", side_effect=RuntimeError("Gemini offline")):
            result = answer(PROBES[1], hits, model=GEMINI_MODEL)
        self.assertIn(hits[0][0].question, result)
        self.assertIn("Bỏ qua bản nháp", result)

    def test_gemini_grounding(self):
        faq = self.faqs[37]
        data = {"status": "answered", "answer": faq.answer, "sourceIds": [faq.id]}
        self.assertEqual(validate(data, [faq]), (faq.answer, [faq]))
        self.assertIsNone(validate({"status": "insufficient"}, [faq]))
        for bad in ({"sourceIds": ["other"]}, {"sourceIds": []}, {"answer": "99 mục"}):
            with self.assertRaises(ValueError):
                validate({**data, **bad}, [faq])
        with patch("rag_chatbot.generation.draft") as call:
            answer(faq.question, [(faq, 1)], model=GEMINI_MODEL)
            call.assert_not_called()

    def test_fusion(self):
        dense = np.array([[.5, .4, .1]])
        fused = hybrid(dense, np.array([[0., 12., 0.]]))
        self.assertEqual(fused.argmax(), 1)
        self.assertAlmostEqual(fused[0, 0], 1/11)

    def test_no_forced_answer(self):
        faq = self.faqs[0]
        self.assertEqual(suggest(self.index, faq.question), ("exact", [faq]))
        for q in UNSUPPORTED:
            self.assertNotEqual(suggest(self.index, q)[0], "exact")
        self.assertEqual(suggest(self.index, "???"), ("no_match", []))
        with self.assertRaises(ValueError):
            self.index.search("  ")


if __name__ == "__main__":
    unittest.main()
