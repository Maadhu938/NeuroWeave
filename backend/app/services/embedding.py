"""Embedding service backed by Hugging Face Inference API."""

from typing import List

import httpx
import numpy as np

from app.config import settings


class EmbeddingError(RuntimeError):
    """Safe diagnostic for an unavailable or incompatible embedding provider."""


def normalize_vectors(data, count: int) -> List[List[float]]:
    try:
        matrix = np.asarray(data, dtype=float)
    except (TypeError, ValueError) as exc:
        raise EmbeddingError("Invalid embedding response") from exc
    if matrix.ndim == 1 and count == 1:
        matrix = matrix[None, :]
    if matrix.ndim == 3 and matrix.shape[1] == 1:
        matrix = matrix[:, 0, :]
    if matrix.shape != (count, 384) or not np.isfinite(matrix).all():
        raise EmbeddingError(f"Expected {count} vectors of 384 finite values, got {matrix.shape}")
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    if not np.isfinite(norms).all() or (norms == 0).any():
        raise EmbeddingError("Invalid vector norm")
    return (matrix / norms).tolist()


async def _fetch_embeddings(texts: List[str]) -> List[List[float]]:
    if not settings.hf_api_key.strip():
        raise EmbeddingError("Missing HF_API_KEY")
    model = settings.embedding_model.strip()
    url = f"https://router.huggingface.co/hf-inference/models/{model}/pipeline/feature-extraction"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            response = await client.post(
                url, headers={"Authorization": f"Bearer {settings.hf_api_key.strip()}"},
                json={"inputs": texts, "truncate": True},
            )
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPStatusError as exc:
        raise EmbeddingError(f"Hugging Face HTTP {exc.response.status_code}") from exc
    except (httpx.RequestError, ValueError) as exc:
        raise EmbeddingError(f"Hugging Face {type(exc).__name__}") from exc
    return normalize_vectors(data, len(texts))


async def embed_batch(texts: List[str]) -> List[List[float]]:
    """Return L2-normalised embeddings for a list of texts."""
    if not texts:
        return []

    return await _fetch_embeddings(texts)


async def embed_single(text: str) -> List[float]:
    """Return L2-normalised embedding for a single text."""
    vectors = await _fetch_embeddings([text])
    return vectors[0]


def cosine_similarity(a: List[float], b: List[float]) -> float:
    """Compute cosine similarity between two embeddings."""
    a_arr = np.array(a)
    b_arr = np.array(b)

    return float(
        np.dot(a_arr, b_arr)
        / (np.linalg.norm(a_arr) * np.linalg.norm(b_arr) + 1e-9)
    )