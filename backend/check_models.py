"""Probe both configured providers with sample data only. No database writes."""
import asyncio

from app.config import settings
from app.services.embedding import embed_batch, EmbeddingError
from app.services.llm import extract_graph, provider_error
from app.services.ingestion import grounded


async def check_groq():
    if not settings.groq_api_key:
        return "Missing GROQ_API_KEY"
    sample = "A CPU is part of a computer. A computer uses memory to store data."
    try:
        labels, _ = grounded(await extract_graph(sample), sample)
        if not labels:
            return "No usable concepts returned"
    except Exception as exc:
        return provider_error(exc)
    return None


async def check_bge():
    try:
        await embed_batch(["Computer memory stores data.", "A processor runs instructions."])
    except EmbeddingError as exc:
        return str(exc)
    return None


async def main():
    results = await asyncio.gather(check_groq(), check_bge())
    for name, error in zip((settings.groq_model, settings.embedding_model), results):
        print(name, error or "OK")
    if any(results):
        print("401/403: check credentials and inference permissions. 404: check model availability.")
        print("429: check quota and rate limits. Connection errors: check network or proxy.")
    return int(any(results))


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
