import json
import unittest
from unittest.mock import patch

import httpx
import numpy as np

from rag_chatbot.sync_vectors import sync


class SyncTests(unittest.TestCase):
    def test_preview_upsert_and_skip_unchanged(self):
        records = []
        faq = dict(id="a", question="Cách đăng ký?", answer="Trực tuyến.",
                   version=1, updated_at="2026-12-18", position=1)

        def handler(request):
            if request.url.path == "/qa_faqs":
                self.assertEqual(request.method, "GET")
                return httpx.Response(200, json=[faq])
            self.assertEqual(request.url.path, "/rag_faq_vectors")
            if request.method == "GET":
                return httpx.Response(200, json=records)
            row, = json.loads(request.content)
            self.assertEqual(len(row.pop("embedding")), 384)
            records[:] = [row]
            return httpx.Response(201)

        with httpx.Client(base_url="https://test.invalid", transport=httpx.MockTransport(handler)) as db:
            with patch("rag_chatbot.sync_vectors.Encoder") as encoder:
                encoder.return_value.encode.return_value = np.ones((1, 384))
                sync(db)
                encoder.assert_not_called()
                sync(db, apply=True)
                sync(db, apply=True)
                encoder.assert_called_once()
                faq["version"] += 1
                sync(db, apply=True)
                self.assertEqual(records[0]["source_version"], 2)
