import re
from sqlalchemy import select
from app.models.models import KnowledgeNode
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth import get_current_user
from app.services.retrieval import search_similar
from app.services.llm import ask_brain_llm

router = APIRouter()


class AskRequest(BaseModel):
    question: str


@router.post("/api/ask")
async def ask_brain(body: AskRequest, user: dict = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if not body.question.strip():
        return {"answer": "Please ask a question.", "relatedConcepts": [], "knowledgeNodes": []}

    question = body.question.strip().lower()
    overview = re.search(r"\b(my (uploaded )?(knowledge|topics|notes|uploads|materials?|concepts)|what topics have i learned|which concepts should i review)\b", question)
    if overview and not re.search(r"\b(?:about|on|from|in|for) my (?:uploaded )?(?:notes|materials?|knowledge)\b", question):
        order = KnowledgeNode.strength.asc() if "review" in question else KnowledgeNode.created_at.desc()
        rows = await db.execute(select(KnowledgeNode).where(
            KnowledgeNode.user_id == user["uid"]).order_by(order, KnowledgeNode.label).limit(12))
        nodes = rows.scalars().all()
    else:
        results = await search_similar(db, body.question, user["uid"], top_k=5)
        nodes = [node for node, _ in results]

    excerpts = {node.label: node.content for node in nodes if node.content and node.content.strip()}
    if not excerpts:
        return {"answer": "I couldn't find matching notes. Try a topic name from your Brain Map or add more study material.", "relatedConcepts": []}
    context_chunks = list(excerpts.values())
    related_concepts = list(excerpts)
    answer = await ask_brain_llm(body.question, context_chunks, related_concepts)

    return {
        "answer": answer,
        "relatedConcepts": related_concepts,
    }
