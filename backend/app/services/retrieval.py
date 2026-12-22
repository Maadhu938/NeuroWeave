"""Vector similarity search + keyword fallback using pgvector."""

import logging
import re
from typing import List, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import KnowledgeNode
from app.services.embedding import embed_single, EmbeddingError


async def search_similar(db: AsyncSession, query: str, user_id: str, top_k: int = 8) -> List[Tuple[KnowledgeNode, float]]:
    """Find the top_k most relevant knowledge nodes combining vector similarity and keyword match."""
    vector_rows = []
    try:
        query_vec = await embed_single("Represent this sentence for searching relevant passages: " + query)
    except EmbeddingError as exc:
        logging.getLogger(__name__).warning("Using keyword retrieval: %s", exc)
        query_vec = None
    if query_vec is not None:
        vec_literal = "[" + ",".join(str(v) for v in query_vec) + "]"
        # 1. Vector similarity search
        vector_sql = text("""
            SELECT id, label, category, content, strength, review_count, quiz_score,
                   last_reviewed, created_at,
                   1 - (embedding <=> cast(:vec as vector)) AS similarity
            FROM knowledge_nodes
            WHERE embedding IS NOT NULL AND user_id = :uid
            ORDER BY embedding <=> cast(:vec as vector)
            LIMIT :k
        """)
        vector_rows = (await db.execute(vector_sql, {"vec": vec_literal, "k": top_k, "uid": user_id})).fetchall()

    # 2. Keyword search — find nodes whose label or content contains query words
    stop = {"is", "of", "to", "in", "on", "what", "explain", "this", "that", "the", "for", "and", "how", "why", "are", "does", "about", "with", "from"}
    terms = list(dict.fromkeys(t for t in re.findall(r"[^\W_]{2,}", query.lower()) if t not in stop))[:8]
    keyword_rows = []
    if terms:
        keyword_sql = text("""
            SELECT id, label, category, content, strength, review_count, quiz_score,
                   last_reviewed, created_at, 0.5 AS similarity
            FROM knowledge_nodes
            WHERE user_id = :uid AND (label ILIKE ANY(CAST(:terms AS text[]))
                OR content ILIKE ANY(CAST(:terms AS text[])))
            ORDER BY (label ILIKE ANY(CAST(:terms AS text[]))) DESC, label
            LIMIT :k
        """)
        keyword_rows = (await db.execute(keyword_sql, {
            "uid": user_id, "terms": [f"%{term}%" for term in terms], "k": top_k,
        })).fetchall()

    # 3. Merge results — vector results first, then keyword matches (deduped)
    seen_ids = set()
    nodes_with_score = []

    for row in keyword_rows:
        if row.label.casefold() in query.casefold() and row.id not in seen_ids:
            seen_ids.add(row.id)
            nodes_with_score.append((_row_to_node(row), 1.0))

    for row in vector_rows:
        if row.id not in seen_ids:
            seen_ids.add(row.id)
            nodes_with_score.append((_row_to_node(row), float(row.similarity)))

    for row in keyword_rows:
        if row.id not in seen_ids:
            seen_ids.add(row.id)
            nodes_with_score.append((_row_to_node(row), 0.5))

    return nodes_with_score[:top_k]


def _row_to_node(row) -> KnowledgeNode:
    return KnowledgeNode(
        id=row.id, label=row.label, category=row.category,
        content=row.content, strength=row.strength,
        review_count=row.review_count, quiz_score=row.quiz_score,
        last_reviewed=row.last_reviewed, created_at=row.created_at,
    )
