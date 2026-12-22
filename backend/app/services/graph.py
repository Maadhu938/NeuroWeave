"""Knowledge graph construction and traversal."""

import math
import re
from collections import defaultdict
from typing import List, Dict

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.nama import current_strength
from app.services.embedding import cosine_similarity
from app.services.preferences import preferences_for
from app.models.models import KnowledgeNode, KnowledgeEdge


PHRASES = {
    "part_of": ("part of", "includes"), "depends_on": ("depends on", "required by"),
    "example_of": ("example of", "has example"), "is_a": ("type of", "has type"),
    "uses": ("uses", "used by"), "similar_to": ("similar to", "similar to"),
    "mentioned_with": ("mentioned with", "mentioned with"),
}


def short_sentences(content):
    for line in re.split(r"(?<=[.!?])\s+|\n+", content or ""):
        line = " ".join(line.split())
        if 0 < len(line) <= 1200:
            yield line


def mentions(label, sentence):
    return re.search(r"(?<!\w)" + re.escape(label.casefold()) + r"(?!\w)", sentence.casefold())


def shared_excerpt(a, b, line):
    first, second = mentions(a.label, line), mentions(b.label, line)
    if not first or not second:
        return None
    start, end = min(first.start(), second.start()), max(first.end(), second.end())
    if end - start > 300:
        return None
    return line[max(0, start - 25):min(len(line), end + 40)]


def shared_sentence(a, b):
    return next((excerpt for n in (a, b) for line in short_sentences(n.content)
                 if (excerpt := shared_excerpt(a, b, line))), None)


def connect_isolated(nodes, adj):
    """Recover missing links from saved text without changing stored review records."""
    index = defaultdict(list)
    for node in nodes:
        first = re.search(r"\w+", node.label.casefold())
        if first:
            index[first.group()].append(node)
    for node in nodes:
        a = str(node.id)
        for line in short_sentences(node.content):
            if not mentions(node.label, line):
                continue
            for token in dict.fromkeys(re.findall(r"\w+", line.casefold())):
                for other in index[token]:
                    b = str(other.id)
                    if a == b or b in adj[a] or max(len(adj[a]), len(adj[b])) >= 7:
                        continue
                    if shared_excerpt(node, other, line):
                        adj[a][b] = adj[b][a] = "mentioned with"

    # Recover semantic neighbours for remaining isolated topics with stored vectors.
    # Keep the threshold conservative and never infer a directional relationship.
    for node in nodes:
        a = str(node.id)
        vector = getattr(node, "embedding", None)
        if len(adj[a]) >= 5 or vector is None:
            continue
        candidates = []
        for other in nodes:
            b = str(other.id)
            other_vector = getattr(other, "embedding", None)
            if a == b or b in adj[a] or other_vector is None or len(adj[b]) >= 7:
                continue
            try:
                score = cosine_similarity(vector, other_vector)
            except (ValueError, TypeError):
                continue
            if math.isfinite(score) and score >= .82:
                candidates.append((score, b))
        for _, b in sorted(candidates, reverse=True)[:7-len(adj[a])]:
            adj[a][b] = adj[b][a] = "similar to"


def build_adjacency(nodes, edges):
    """Rank legacy edges without modifying the stored graph or review history."""
    adj = defaultdict(dict)
    by_id = {n.id: n for n in nodes}
    ranked = []
    for edge in edges:
        a, b = by_id.get(edge.source_id), by_id.get(edge.target_id)
        if not a or not b or a.id == b.id:
            continue
        relation = edge.relation_type
        recognized = relation in PHRASES
        weight = edge.weight or 0.0
        if relation not in PHRASES:
            nearby = shared_sentence(a, b)
            if nearby:
                relation = "mentioned_with"
            elif weight >= .82 and a.content != b.content:
                relation = "similar_to"
            else:
                continue
        explicit = relation not in {"similar_to", "mentioned_with"}
        ranked.append((explicit, weight, str(a.id), str(b.id), relation, recognized))
    for explicit, _, a, b, relation, recognized in sorted(ranked, reverse=True):
        limit = 7 if recognized else 3
        if b in adj[a] or (not explicit and max(len(adj[a]), len(adj[b])) >= limit):
            continue
        adj[a][b], adj[b][a] = PHRASES[relation]
    return adj


async def get_graph_data(db: AsyncSession, user_id: str) -> Dict:
    """Return all nodes with position hints for the Brain Map."""
    nodes = (await db.execute(select(KnowledgeNode).where(KnowledgeNode.user_id == user_id))).scalars().all()
    edges = (await db.execute(select(KnowledgeEdge).where(KnowledgeEdge.user_id == user_id))).scalars().all()

    adj = build_adjacency(nodes, edges)
    if nodes and (await preferences_for(db, user_id)).smartConnections:
        connect_isolated(nodes, adj)
    by_id = {str(n.id): n for n in nodes}

    # Assign positions using a simple force-directed seed
    result_nodes = []
    for i, node in enumerate(nodes):
        nid = str(node.id)
        angle = (i / max(len(nodes), 1)) * 6.2832
        radius = 200 + (i % 3) * 80
        result_nodes.append({
            "id": nid,
            "label": node.label,
            "x": round(400 + radius * math.cos(angle)),
            "y": round(300 + radius * math.sin(angle)),
            "strength": round((current_strength(node)) * 100),
            "connections": list(adj[nid]),
            "relations": adj[nid],
            "evidence": {other: line for other in adj[nid] if adj[nid][other] == "mentioned with"
                         and (line := shared_sentence(node, by_id[other]))},
            "category": node.category,
        })
    return {"nodes": result_nodes}


async def get_heatmap_data(db: AsyncSession, user_id: str) -> List[Dict]:
    """Return topic-level strength summary for the memory heatmap."""
    nodes = (await db.execute(select(KnowledgeNode).where(KnowledgeNode.user_id == user_id))).scalars().all()
    result = []
    for n in nodes:
        s = round((current_strength(n)) * 100)
        if s >= 85:
            cat = "strong"
        elif s >= 70:
            cat = "moderate"
        elif s >= 60:
            cat = "weak"
        else:
            cat = "critical"
        result.append({"topic": n.label, "strength": s, "category": cat})
    return result


async def get_node_by_label(db: AsyncSession, label: str, user_id: str) -> KnowledgeNode | None:
    return (await db.execute(
        select(KnowledgeNode).where(
            KnowledgeNode.label == label,
            KnowledgeNode.user_id == user_id,
        )
    )).scalar_one_or_none()
