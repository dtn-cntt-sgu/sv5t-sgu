"""Feed local E5 document vectors into the production Node.js retriever."""
import json
import subprocess
from dataclasses import asdict
from pathlib import Path

from rag_chatbot.benchmark import check_labels
from rag_chatbot.challenge import QUESTIONS
from rag_chatbot.pipeline_test.testset import eval_set
from rag_chatbot.retrieval import Index, Encoder, load_faqs

if __name__ == "__main__":
    faqs = load_faqs()
    check_labels(faqs)
    index = Index(faqs, Encoder("e5"), focused=True)
    data = {"faqs": [asdict(f) for f in faqs], "vectors": index.vectors.tolist(),
            "suites": {"dev": eval_set, "challenge": QUESTIONS}}
    subprocess.run(["node", "--experimental-strip-types", "scripts/rag-benchmark.mjs"],
                   input=json.dumps(data), text=True, check=True, cwd=Path(__file__).resolve().parents[1])
