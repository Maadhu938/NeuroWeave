"""NAMA stores strength at review time. Reading a forecast never changes it."""
import math
from datetime import datetime, timedelta
from typing import List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import KnowledgeNode, ReviewLog


def current_strength(node, at=None):
    if not node.review_count:
        return 0.0
    elapsed = ((at or datetime.utcnow()) - node.last_reviewed) if node.last_reviewed else timedelta()
    days = max(0, elapsed.total_seconds() / 86400)
    decay = 0.20 * min(1, math.log1p(days) / 5)
    return round(max(0.0, (node.strength or 0) - decay), 6)


def interval(score, streak):
    if score <= .20:
        return timedelta(minutes=10)
    if score <= .40:
        return timedelta(hours=1)
    if score <= .60:
        return timedelta(hours=6)
    if score <= .80:
        return timedelta(days=1)
    return timedelta(days=(3, 7, 14, 30)[min(4, max(1, streak)) - 1])


def apply_review(node, score, at):
    previous = current_strength(node, at)
    node.strength = round(.4 * previous + .6 * score if node.review_count else score, 6)
    node.excellent_streak = (node.excellent_streak or 0) + 1 if score > .8 else 0
    node.next_review_at = at + interval(score, node.excellent_streak)
    node.last_reviewed = at
    node.review_count += 1
    return previous


async def backfill_reviews(db):
    """Replay logged scores once for topics created before scheduling existed."""
    old = (await db.execute(select(KnowledgeNode).where(
        KnowledgeNode.review_count > 0, KnowledgeNode.next_review_at.is_(None)
    ).with_for_update())).scalars().all()
    if not old:
        return
    by_id = {n.id: n for n in old}
    logs = (await db.execute(select(ReviewLog).join(KnowledgeNode, KnowledgeNode.id == ReviewLog.node_id)
        .where(KnowledgeNode.next_review_at.is_(None), KnowledgeNode.review_count > 0,
               ReviewLog.score.is_not(None)).order_by(ReviewLog.reviewed_at, ReviewLog.id))).scalars()
    counts = {}
    for log in logs:
        node = by_id.get(log.node_id)
        if node is None or node.user_id != log.user_id:
            continue
        if node.id not in counts:
            counts[node.id] = node.review_count
            node.review_count = 0
        apply_review(node, log.score, log.reviewed_at)
    for node in old:
        if node.id in counts:
            node.review_count = counts[node.id]
        else:
            node.strength = node.quiz_score or 0
            node.next_review_at = (node.last_reviewed or datetime.utcnow()) + interval(node.strength, 1)
    await db.flush()


async def decay_curve(db: AsyncSession, concept: str, user_id: str) -> List[dict]:
    """Return a projected 30-day decay curve for a concept using real review dates."""
    node = (await db.execute(
        select(KnowledgeNode).where(KnowledgeNode.label == concept, KnowledgeNode.user_id == user_id)
    )).scalar_one_or_none()

    if not node:
        return []

    now = datetime.utcnow()
    return [{"day": day, "strength": round(current_strength(node, now + timedelta(days=day)), 3),
             "reviewed": False, "reviewCount": node.review_count} for day in range(31)]
