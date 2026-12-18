"""Nhúng văn bản bằng model đã có trên máy và đưa vector về độ dài 1."""
import warnings

import numpy as np

from rag_chatbot.preprocessing import normalize

MODELS = ("nomic-raw", "nomic", "bge-m3", "e5")


class Encoder:
    def __init__(self, name):
        if name not in MODELS:
            raise ValueError(name)
        self.name = name
        if name == "e5":
            # Không cần widget tiến độ trong Jupyter khi nạp model từ ổ đĩa.
            with warnings.catch_warnings():
                warnings.filterwarnings("ignore", message="IProgress not found.*")
                from sentence_transformers import SentenceTransformer
            self.model = SentenceTransformer("intfloat/multilingual-e5-small",
                                             local_files_only=True, device="cpu")
        else:
            from ollama import Client
            self.client = Client(host="http://127.0.0.1:11434", timeout=180, trust_env=False)
            self.model = "nomic-embed-text" if name.startswith("nomic") else name

    def encode(self, texts, kind="query"):
        prefix = ""
        if self.name == "nomic":
            prefix = "search_query: " if kind == "query" else "search_document: "
        if self.name == "e5":
            prefix = "passage: " if kind == "full" else "query: "
        inputs = [prefix + normalize(t) for t in texts]
        if self.name == "e5":
            vectors = self.model.encode(inputs, batch_size=16, show_progress_bar=False)
        else:
            vectors = []
            for start in range(0, len(inputs), 16):
                result = self.client.embed(model=self.model, input=inputs[start:start+16],
                                           truncate=False)
                vectors.extend(result.embeddings)
        matrix = np.asarray(vectors, dtype=np.float32)
        if matrix.ndim != 2 or len(matrix) != len(texts) or not np.isfinite(matrix).all():
            raise ValueError("Vector không hợp lệ")
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        if np.any(norms == 0):
            raise ValueError("Vector rỗng")
        return matrix / norms
