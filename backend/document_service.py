import os
import shutil
from pypdf import PdfReader
from typing import List
from .ai_service import get_embedding


def extract_text_from_pdf(file_path: str) -> str:
    reader = PdfReader(file_path)
    pages = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages.append(text.strip())
    return "\n\n".join(pages)


def extract_text_from_txt(file_path: str) -> str:
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> List[str]:
    """Split text into overlapping chunks for better retrieval."""
    words = text.split()
    chunks = []
    i = 0
    while i < len(words):
        chunk_words = words[i: i + chunk_size]
        chunks.append(" ".join(chunk_words))
        i += chunk_size - overlap
    return [c for c in chunks if len(c.strip()) > 50]


def process_document(file_path: str, file_type: str) -> List[dict]:
    """Extract text, split into chunks, and get embeddings."""
    if file_type == "pdf":
        text = extract_text_from_pdf(file_path)
    elif file_type in ("txt", "text"):
        text = extract_text_from_txt(file_path)
    else:
        # Try text for other types
        try:
            text = extract_text_from_txt(file_path)
        except Exception:
            return []

    chunks = chunk_text(text)
    result = []
    for i, chunk in enumerate(chunks):
        embedding = get_embedding(chunk)
        result.append({
            "chunk_index": i,
            "content": chunk,
            "embedding": embedding
        })
    return result
