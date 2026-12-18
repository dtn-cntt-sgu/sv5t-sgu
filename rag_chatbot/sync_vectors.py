"""Đồng bộ FAQ chung tới pgvector. Chỉ ghi khi có --apply."""
import argparse
import hashlib
from pathlib import Path
from urllib.parse import urlparse

import httpx
from dotenv import dotenv_values

from rag_chatbot.embeddings import Encoder
from rag_chatbot.faq_data import FAQ
from rag_chatbot.preprocessing import focus, with_topic

MODEL_ID = "multilingual-e5-small:faq-v1"


def prepare(faqs, current):
    old = {r["faq_id"]: r for r in current}
    rows = []
    for faq in faqs:
        text = focus(with_topic(faq))
        metadata = {
            "faq_id": faq.id,
            "source_version": faq.version,
            "model_id": MODEL_ID,
            "content_hash": hashlib.sha256(text.encode()).hexdigest(),
        }
        if old.get(faq.id) != metadata:
            rows.append((metadata, text))
    return rows


def read_all(db, table, columns, order):
    rows = []
    while True:
        result = db.get(table, params={"select": columns, "order": order,
                                      "offset": len(rows), "limit": 500})
        result.raise_for_status()
        batch = result.json()
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < 500:
            break
    return rows


def sync(db, apply=False):
    faqs = [FAQ(**f) for f in read_all(db, "qa_faqs",
            "id,position,version,updated_at,question,answer", "id.asc")]
    current = read_all(db, "rag_faq_vectors",
                       "faq_id,source_version,model_id,content_hash", "faq_id.asc")
    updates = prepare(faqs, current)
    print(f"Tổng số FAQ {len(faqs)} · cần cập nhật {len(updates)}")
    if not apply or not updates:
        return
    encoder = Encoder("e5")
    for start in range(0, len(updates), 50):
        batch = updates[start:start+50]
        vectors = encoder.encode([text for _, text in batch], "question")
        payload = [dict(meta, embedding=v.tolist()) for (meta, _), v in zip(batch, vectors)]
        result = db.post("rag_faq_vectors", params={"on_conflict": "faq_id"}, json=payload,
                         headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
        result.raise_for_status()
    print("Đã ghi vector.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", required=True, type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    env = dotenv_values(args.env_file)
    url = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    target = urlparse(url)
    if not key or not target.hostname or (target.scheme != "https" and
            target.hostname not in ("localhost", "127.0.0.1")):
        parser.error("Kiểm tra cấu hình Supabase trong file môi trường.")
    headers = {"apikey": key}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    print("Đích", target.hostname, "·", "ghi dữ liệu" if args.apply else "chỉ kiểm tra")
    with httpx.Client(base_url=url + "/rest/v1/", headers=headers, timeout=30) as client:
        sync(client, args.apply)
