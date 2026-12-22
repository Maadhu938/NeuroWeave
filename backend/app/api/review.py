"""Review / Quiz API — generate quiz questions for a concept and record review results."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import datetime, timezone

from app.database import get_db
from app.auth import get_current_user
from app.models.models import KnowledgeNode, ReviewLog
from app.services.llm import generate_quiz_llm
from app.services.nama import apply_review, current_strength

router = APIRouter()


class GenerateQuizRequest(BaseModel):
    concept: str
    count: int = 5


class SubmitAnswerRequest(BaseModel):
    concept: str
    score: float = Field(..., ge=0.0, le=1.0)  # constrained to 0-1


@router.post("/api/review/quiz")
async def generate_quiz(
    body: GenerateQuizRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate quiz questions for a concept using the user's knowledge content."""
    node = (await db.execute(
        select(KnowledgeNode).where(
            KnowledgeNode.label == body.concept,
            KnowledgeNode.user_id == user["uid"],
        )
    )).scalar_one_or_none()

    if not node:
        return {"questions": [], "concept": body.concept, "strength": 0}

    num_questions = max(1, min(body.count, 15))  # clamp between 1 and 15
    try:
        questions = await generate_quiz_llm(node.label, node.content, count=num_questions)
    except RuntimeError as exc:
        raise HTTPException(503, "We could not prepare this quiz. Please try again later.") from exc
    if not questions:
        raise HTTPException(503, "We could not prepare this quiz. Please try again later.")
    return {
        "questions": questions,
        "concept": node.label,
        "strength": round(current_strength(node) * 100),
    }


@router.post("/api/review/submit")
async def submit_review(
    body: SubmitAnswerRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Record a review result — update quiz score, review count, and NAMA strength."""
    node = (await db.execute(
        select(KnowledgeNode).where(
            KnowledgeNode.label == body.concept,
            KnowledgeNode.user_id == user["uid"],
        ).with_for_update()
    )).scalar_one_or_none()

    if not node:
        raise HTTPException(404, "Concept not found")

    # Update node stats
    previous = apply_review(node, body.score, datetime.utcnow())
    # Weighted running average for quiz score
    old_score = node.quiz_score or 0.0
    node.quiz_score = body.score if node.review_count == 1 else round(old_score * 0.7 + body.score * 0.3, 3)


    # Log the review
    log = ReviewLog(
        user_id=user["uid"],
        node_id=node.id,
        score=body.score,
        reviewed_at=node.last_reviewed,
    )
    db.add(log)


    await db.commit()

    return {
        "success": True,
        "previousStrength": round(previous * 100),
        "nextReviewAt": node.next_review_at.isoformat() + "Z",
        "newStrength": round(node.strength * 100),
        "reviewCount": node.review_count,
        "quizScore": round(node.quiz_score * 100),
    }
