"""Local FAISS Vector DB + Ollama embeddings for semantic email RAG.

Stores L2-normalized embedding vectors in `emails.index` (cosine similarity via
IndexFlatIP) alongside chunk metadata in `metadata.json` under `vector_db_dir`.
Both files are gitignored and can be wiped at any time via `clear()`.
"""
from __future__ import annotations

import json
import logging
import threading
from dataclasses import dataclass
from pathlib import Path

import faiss
import httpx
import numpy as np

from app.config import Settings
from app.core.exceptions import ConfigurationError, UpstreamError
from app.models.email import EmailContext
from app.services.chunk_summarizer import split_text_into_chunks
from app.services.email_processor import clean_email_body

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class SearchHit:
    message_id: str
    subject: str
    sender_name: str
    sender_address: str
    chunk_text: str
    chunk_index: int
    score: float


def _embed_via_ollama(texts: list[str], settings: Settings) -> np.ndarray:
    """Call Ollama /api/embed (or fallback /api/embeddings) and return normalized float32 matrix."""
    if not texts:
        return np.zeros((0, 0), dtype=np.float32)

    base = settings.ollama_base_url.rstrip("/")
    model = settings.embedding_model
    timeout = max(30.0, settings.ai_timeout_seconds)

    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                f"{base}/api/embed",
                json={"model": model, "input": texts},
            )
            if resp.status_code == 404 and "api/embed" not in resp.text.lower():
                # Model missing (e.g., nomic-embed-text not pulled yet) vs old Ollama route.
                if "model" in resp.text.lower() or "not found" in resp.text.lower():
                    raise ConfigurationError(
                        f"Embedding model '{model}' not found in Ollama. Run: ollama pull {model}"
                    )
            if resp.status_code == 404:
                # Legacy Ollama fallback: /api/embeddings (one prompt per request).
                vectors: list[list[float]] = []
                for item in texts:
                    r = client.post(
                        f"{base}/api/embeddings",
                        json={"model": model, "prompt": item},
                    )
                    if r.status_code != 200:
                        raise ConfigurationError(
                            f"Embedding model '{model}' unavailable in Ollama. Run: ollama pull {model}"
                        )
                    vectors.append(r.json()["embedding"])
                arr = np.asarray(vectors, dtype=np.float32)
            elif resp.status_code != 200:
                body = resp.text[:200]
                if "not found" in body.lower():
                    raise ConfigurationError(
                        f"Embedding model '{model}' not found in Ollama. Run: ollama pull {model}"
                    )
                raise UpstreamError(f"Ollama embedding request failed (HTTP {resp.status_code}).")
            else:
                data = resp.json()
                embeddings = data.get("embeddings")
                if not embeddings:
                    raise UpstreamError("Ollama returned empty embeddings.")
                arr = np.asarray(embeddings, dtype=np.float32)
    except (ConfigurationError, UpstreamError):
        raise
    except httpx.HTTPError as exc:
        logger.warning("Ollama embedding network error: %s", exc.__class__.__name__)
        raise UpstreamError(
            "Could not reach Ollama for embeddings. Make sure Ollama is running on "
            f"{base}."
        ) from exc

    if arr.ndim != 2 or arr.shape[0] != len(texts):
        raise UpstreamError("Unexpected embedding array shape from Ollama.")

    # L2-normalize so Inner Product == cosine similarity.
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return (arr / norms).astype(np.float32)


class EmailVectorStore:
    """Thread-safe local FAISS index with JSON metadata sidecar."""

    def __init__(self, store_dir: str | Path, *, embed_fn=None) -> None:
        self.dir = Path(store_dir)
        self.index_path = self.dir / "emails.index"
        self.meta_path = self.dir / "metadata.json"
        self._embed_fn = embed_fn or _embed_via_ollama
        self._lock = threading.Lock()
        self._index: faiss.Index | None = None
        self._metadata: list[dict] = []
        self._load()

    def _load(self) -> None:
        if self.index_path.exists() and self.meta_path.exists():
            try:
                self._index = faiss.read_index(str(self.index_path))
                self._metadata = json.loads(self.meta_path.read_text(encoding="utf-8"))
                if self._index.ntotal != len(self._metadata):
                    logger.warning("FAISS index/metadata mismatch; resetting store.")
                    self._index = None
                    self._metadata = []
            except Exception as exc:  # pragma: no cover - defensive recovery
                logger.warning("Could not load FAISS store (%s); starting fresh.", exc)
                self._index = None
                self._metadata = []

    def _persist(self) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        if self._index is not None and self._metadata:
            faiss.write_index(self._index, str(self.index_path))
            self.meta_path.write_text(
                json.dumps(self._metadata, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        else:
            if self.index_path.exists():
                self.index_path.unlink()
            if self.meta_path.exists():
                self.meta_path.unlink()

    def status(self, settings: Settings) -> dict:
        with self._lock:
            unique_emails = {m.get("message_id") for m in self._metadata if m.get("message_id")}
            return {
                "backend": "faiss",
                "embedding_model": settings.embedding_model,
                "indexed_chunks": len(self._metadata),
                "indexed_emails": len(unique_emails),
                "dimension": int(self._index.d) if self._index is not None else None,
                "storage_path": str(self.dir),
            }

    def clear(self) -> None:
        with self._lock:
            self._index = None
            self._metadata = []
            self._persist()

    def index_emails(self, emails: list[EmailContext], settings: Settings) -> dict:
        """Chunk, embed, deduplicate by message_id, and persist into FAISS."""
        if not emails:
            return self.status(settings)

        new_records: list[dict] = []
        incoming_ids: set[str] = set()
        for email in emails:
            mid = (email.message_id or f"{email.subject}|{email.sender.address}").strip()
            incoming_ids.add(mid)
            cleaned = clean_email_body(email.body_text or "", max_chars=50_000)
            header = f"Subject: {email.subject or '(No subject)'}\nFrom: {email.sender.name or email.sender.address}"
            chunks = split_text_into_chunks(cleaned, max_chars=settings.rag_chunk_chars) or [""]
            for idx, chunk in enumerate(chunks):
                embed_text = f"{header}\n{chunk}".strip()
                new_records.append(
                    {
                        "message_id": mid,
                        "subject": email.subject or "(No subject)",
                        "sender_name": email.sender.name or email.sender.address or "Unknown",
                        "sender_address": email.sender.address or "",
                        "chunk_index": idx,
                        "chunk_text": chunk or email.subject or "",
                        "embed_text": embed_text,
                    }
                )

        if not new_records:
            return self.status(settings)

        with self._lock:
            # Keep existing chunks for emails NOT being replaced, re-embed cleanly on upsert.
            kept_meta = [m for m in self._metadata if m.get("message_id") not in incoming_ids]
            combined = kept_meta + new_records

            # Embed only new_records if existing vectors match; otherwise rebuild cleanly.
            if self._index is not None and len(kept_meta) == len(self._metadata):
                new_vecs = self._embed_fn([r["embed_text"] for r in new_records], settings)
                if self._index.d != new_vecs.shape[1]:
                    raise UpstreamError(
                        f"Embedding dimension mismatch ({self._index.d} vs {new_vecs.shape[1]}). "
                        "Clear the index before switching embedding models."
                    )
                self._index.add(new_vecs)
                self._metadata = combined
            else:
                all_vecs = self._embed_fn([r["embed_text"] for r in combined], settings)
                dim = all_vecs.shape[1]
                index = faiss.IndexFlatIP(dim)
                index.add(all_vecs)
                self._index = index
                self._metadata = combined

            self._persist()
            unique_emails = {m.get("message_id") for m in self._metadata if m.get("message_id")}
            return {
                "backend": "faiss",
                "embedding_model": settings.embedding_model,
                "indexed_chunks": len(self._metadata),
                "indexed_emails": len(unique_emails),
                "new_chunks_added": len(new_records),
                "dimension": int(self._index.d) if self._index is not None else None,
                "storage_path": str(self.dir),
            }

    def search(self, query: str, settings: Settings, *, top_k: int | None = None) -> list[SearchHit]:
        """Return top-K semantically similar email chunks for `query`."""
        cleaned = query.strip()
        if not cleaned:
            return []

        with self._lock:
            if self._index is None or not self._metadata:
                return []
            q_vec = self._embed_fn([cleaned], settings)
            if self._index.d != q_vec.shape[1]:
                raise UpstreamError(
                    f"Embedding dimension mismatch ({self._index.d} vs {q_vec.shape[1]}). "
                    "Clear the index before switching embedding models."
                )
            k = max(1, min(top_k or settings.rag_top_k, len(self._metadata)))
            scores, indices = self._index.search(q_vec, k)
            hits: list[SearchHit] = []
            for score, idx in zip(scores[0], indices[0]):
                if idx < 0 or idx >= len(self._metadata):
                    continue
                rec = self._metadata[idx]
                hits.append(
                    SearchHit(
                        message_id=rec["message_id"],
                        subject=rec["subject"],
                        sender_name=rec["sender_name"],
                        sender_address=rec["sender_address"],
                        chunk_text=rec["chunk_text"],
                        chunk_index=rec["chunk_index"],
                        score=round(float(score), 4),
                    )
                )
            return hits


_STORES: dict[str, EmailVectorStore] = {}
_STORES_LOCK = threading.Lock()


def get_vector_store(settings: Settings) -> EmailVectorStore:
    key = str(Path(settings.vector_db_dir).resolve())
    with _STORES_LOCK:
        if key not in _STORES:
            _STORES[key] = EmailVectorStore(key)
        return _STORES[key]
