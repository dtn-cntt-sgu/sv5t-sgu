"""Đọc snapshot Markdown. Mỗi cặp hỏi và đáp tạo thành một chunk."""
import html
import re
from dataclasses import dataclass
from pathlib import Path

SNAPSHOT = Path(__file__).resolve().parents[1] / "raw_data/FAQ_no_count.md"
HEADER = re.compile(
    r"<!--\s*faq_id:\s*([^;]+);\s*position:\s*(\d+);\s*version:\s*(\d+);"
    r"\s*updated_at:\s*(\S+)\s*-->"
)
BODY = re.compile(
    r"\s*\*\*Câu hỏi(?: (\d+))?:\*\*[ \t]*([^\n]+)\s*"
    r"\*\*Trả lời(?: (\d+))?:\*\*\s*((?:>[^\n]*(?:\n|$))+)\s*"
)


@dataclass(frozen=True)
class FAQ:
    id: str
    position: int
    version: int
    updated_at: str
    question: str
    answer: str


def unescape(text):
    return html.unescape(re.sub(r"\\(.)", r"\1", text)).strip()


def load_faqs(path=SNAPSHOT):
    raw = Path(path).read_text(encoding="utf-8")
    count = re.search(r"(?m)^faq_count: (\d+)$", raw)
    headers = list(HEADER.finditer(raw))
    if (not headers or not count or len(headers) != int(count[1])
            or len(headers) != raw.count("<!-- faq_id:")):
        raise ValueError("Kiểm tra faq_count và metadata của snapshot")
    faqs = []
    for i, header in enumerate(headers):
        uid, pos, version, updated = header.groups()
        end = headers[i+1].start() if i+1 < len(headers) else len(raw)
        body = BODY.fullmatch(raw[header.end():end])
        if not body or any(n and n != pos for n in (body[1], body[3])):
            raise ValueError(f"Sai cấu trúc FAQ {pos}")
        answer = unescape(re.sub(r"(?m)^> ?", "", body[4]))
        question = unescape(body[2])
        if not answer or not question:
            raise ValueError(f"Thiếu nội dung FAQ {pos}")
        faqs.append(FAQ(uid.strip(), int(pos), int(version), updated, question, answer))
    if len({f.id for f in faqs}) != len(faqs):
        raise ValueError("Trùng faq_id")
    return faqs
