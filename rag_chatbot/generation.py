"""Trả nguồn gốc, tùy chọn tổng hợp bằng Gemini Developer API."""
import json
import os
import re
from pathlib import Path

from rag_chatbot.preprocessing import normalize

CONFIG = json.loads(Path(__file__).with_name("gemini.json").read_text(encoding="utf-8"))
GEMINI_MODEL = os.getenv("GEMINI_MODEL", CONFIG["model"])


def numbers(text):
    """So sánh 01 như 1 và 3,2 như 3.2, vẫn phân biệt 90 với 90%."""
    tokens = re.findall(r"\d+(?:[.,]\d+)?%?", text)
    return {re.sub(r"^0+(?=\d)", "", t.replace(",", ".")) for t in tokens}


def validate(data, faqs):
    if not isinstance(data, dict):
        raise ValueError("Sai cấu trúc phản hồi")
    if data.get("status") == "insufficient":
        return None
    ids, text = data.get("sourceIds"), data.get("answer")
    by_id = {f.id: f for f in faqs}
    if (data.get("status") != "answered" or not isinstance(text, str) or not text.strip()
            or not isinstance(ids, list) or not 1 <= len(ids) <= len(faqs)
            or any(not isinstance(uid, str) or uid not in by_id for uid in ids)
            or len(set(ids)) != len(ids)):
        raise ValueError("Nguồn không hợp lệ")
    cited = [by_id[uid] for uid in ids]
    if numbers(text) - numbers(" ".join(f.answer for f in cited)):
        raise ValueError("Có số liệu ngoài nguồn")
    return text.strip(), cited


def draft(query, faqs, model=GEMINI_MODEL):
    import httpx
    from dotenv import dotenv_values

    key = os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY_1")
    if not key:
        key = dotenv_values(Path(__file__).with_name(".env")).get("GEMINI_API_KEY_1")
    if not key or not re.fullmatch(r"gemini-[a-z0-9.-]+", model):
        raise RuntimeError("Thiếu khóa hoặc tên model Gemini không hợp lệ.")
    sources = [{"id": f.id, "question": f.question, "answer": f.answer} for f in faqs]
    data = json.dumps({"question": query, "sources": sources}, ensure_ascii=False)
    payload = {
        "systemInstruction": {"parts": [{"text": CONFIG["instruction"]}]},
        "contents": [{"role": "user", "parts": [{"text": data}]}],
        "generationConfig": CONFIG["generationConfig"],
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    try:
        response = httpx.post(url, headers={"x-goog-api-key": key}, json=payload, timeout=20)
        if not response.is_success:
            raise RuntimeError(f"Gemini trả HTTP {response.status_code}.")
        candidate = response.json()["candidates"][0]
        if candidate["finishReason"] != "STOP":
            raise ValueError("Phản hồi chưa hoàn chỉnh")
        raw = "".join(p["text"] for p in candidate["content"]["parts"] if not p.get("thought"))
        return validate(json.loads(raw), faqs)
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise RuntimeError("Gemini không phản hồi hoặc nội dung không khớp nguồn.") from None


def answer(query, hits, *, selected=None, model=None):
    """Mặc định chỉ đọc FAQ local. Truyền model để gọi Gemini với tối đa 3 nguồn."""
    if not query.strip() or not any(c.isalnum() for c in query) or not hits:
        return "Bạn hãy nhập câu hỏi cụ thể hơn về Sinh viên 5 tốt."
    candidates = [faq for faq, _ in hits[:3]]
    exact = [f for f in candidates if normalize(f.question) == normalize(query)]
    if selected is not None:
        source = next((f for f in candidates if f.position == selected), None)
        if source is None:
            raise ValueError("Hãy chọn một số FAQ trong danh sách vừa tìm được.")
        heading = "FAQ đã chọn"
    elif len(exact) == 1:
        source, heading = exact[0], "FAQ trùng khớp"
    elif model:
        try:
            result = draft(query, candidates, model)
        except (RuntimeError, ImportError) as exc:
            heading = f"Bỏ qua bản nháp. {exc}"
        else:
            if result:
                text, cited = result
                return text + "\n\n" + "\n".join(
                    f"Nguồn FAQ {f.position} · {f.question} (v{f.version})" for f in cited)
            heading = "FAQ chưa đủ thông tin để trả lời chắc chắn."
        return heading + "\n" + "\n".join(
            f"FAQ {f.position} · {f.question}" for f in candidates)
    else:
        source, heading = candidates[0], "FAQ gợi ý · Hãy kiểm tra câu hỏi gốc"
    return (f"{heading}\n{source.question}\n\n{source.answer}"
            f"\n\nNguồn FAQ {source.position} · phiên bản {source.version}")
