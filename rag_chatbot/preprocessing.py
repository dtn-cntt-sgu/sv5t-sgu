"""Chuẩn hóa bản dùng để tìm kiếm, giữ nguyên bản hiển thị cho sinh viên."""
import json
import re
import unicodedata
from pathlib import Path

TOPICS = json.loads(Path(__file__).with_name("topics.json").read_text(encoding="utf-8"))


def with_topic(faq):
    entry = TOPICS.get(faq.id)
    if entry and entry["version"] == faq.version:
        return f"{entry['topic']}. {faq.question}"
    return faq.question


def normalize(text):
    text = unicodedata.normalize("NFC", text).lower().strip()
    if not text:
        raise ValueError("Câu hỏi trống")
    text = re.sub(r"\bsv5t\b", "sinh viên 5 tốt", text)
    return re.sub(r"\bkí\b", "ký", text)


def focus(text):
    """Remove the corpus-wide topic, preserving distinctions like 'tiêu biểu'."""
    text = normalize(text)
    text = re.sub(r"\b(?:danh hiệu\s+)?[“\"]?sinh viên 5 tốt[”\"]?", " ", text)
    aliases = {
        "gpa": "điểm trung bình học tập", "đrl": "điểm rèn luyện",
        "nckh": "nghiên cứu khoa học", "clb": "câu lạc bộ",
        "năm ngày": "5 ngày", "đóng dấu": "mộc",
        "nợ học phần": "nợ môn", "game": "thể thao điện tử",
    }
    text = re.sub(r"(?<![.,])\b05\b", "5", text)
    for term, replacement in aliases.items():
        text = re.sub(rf"\b{term}\b", replacement, text)
    return " ".join(text.split()) or "sinh viên 5 tốt"


def terms(text):
    # Fold accents for lexical matching only. Keep decimal scores as one token.
    text = unicodedata.normalize("NFD", normalize(text)).replace("đ", "d")
    text = "".join(c for c in text if not unicodedata.combining(c))
    words = re.findall(r"\d+[.,]\d+|\w+", text.replace(",", "."))
    return words + [a + "_" + b for a, b in zip(words, words[1:])]
