"""Study planner — adaptive scheduling based on NAMA strength scores."""

from datetime import datetime, timezone, timedelta
from typing import Dict, List

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.preferences import preferences_for
from app.models.models import KnowledgeNode, ReviewLog
from app.services.nama import current_strength


async def get_study_plan_data(db: AsyncSession, user_id: str, manual: bool = False, offset: int = 0) -> Dict:
    """Build StudyPlanData matching the frontend contract."""

    nodes = (await db.execute(select(KnowledgeNode).where(KnowledgeNode.user_id == user_id))).scalars().all()

    if not nodes:
        return _empty_plan()

    # ── Real review data ────────────────────────────────────
    prefs = await preferences_for(db, user_id)
    enabled = prefs.autoStudyPlans or manual
    budget = int(prefs.studyDuration.split()[0])
    shift = timedelta(minutes=offset)
    now = datetime.utcnow() + shift
    week_start = now - timedelta(days=now.weekday())  # Monday 00:00
    week_start = week_start.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)

    # Reviews done this week grouped by weekday (0=Mon … 6=Sun)
    week_logs = (await db.execute(
        select(ReviewLog).where(
            ReviewLog.user_id == user_id,
            ReviewLog.reviewed_at >= week_start - shift,
            ReviewLog.reviewed_at <= now - shift,
        ).order_by(ReviewLog.reviewed_at.desc())
    )).scalars().all()

    labels = {node.id: node.label for node in nodes}
    reviews_by_day = [[] for _ in range(7)]
    for log in week_logs:
        day = (log.reviewed_at + shift).weekday()
        reviews_by_day[day].append({
            "concept": labels.get(log.node_id, "Reviewed concept"),
            "score": round(log.score * 100) if log.score is not None else None,
        })

    # Reviews done today
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_logs = [l for l in week_logs if l.reviewed_at >= today_start - shift]

    reviewed_nodes = [n for n in nodes if n.review_count > 0]

    # Nodes that are genuinely mastered: reviewed at least once AND strength >= 0.8
    mastered = sum(1 for n in nodes if n.review_count > 0 and (current_strength(n)) >= 0.8)

    # ── Sort by strength ascending → weakest first ──────────
    utc_now = now - shift
    scheduled = sorted((n for n in nodes if n.next_review_at and n.next_review_at > utc_now),
                       key=lambda n: n.next_review_at)
    pending = sorted((n for n in nodes if not n.next_review_at or n.next_review_at <= utc_now),
                     key=lambda n: (n.next_review_at is None, current_strength(n), n.label)) if enabled else []
    recommendations = []
    minutes = 0
    for node in pending:
        strength = current_strength(node)
        duration = 15 if strength < 0.3 else 10 if strength < 0.6 else 5
        if minutes + duration > budget:
            break
        minutes += duration
        recommendations.append({
            "concept": node.label,
            "time": f"{duration} min",
            "priority": "critical" if strength < 0.25 else "high" if strength < 0.45 else "medium" if strength < 0.65 else "low",
            "strength": round(strength * 100),
        })

    # Actual activity only. The daily budget is an estimate for today's plan.
    week_schedule = [
        {"day": day, "completed": len(reviews_by_day[i]), "reviews": reviews_by_day[i],
         "sessions": len(reviews_by_day[i]), "total": minutes if i == now.weekday() else 0}
        for i, day in enumerate(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
    ]

    milestones = []

    # 1. Master 10 concepts — must be reviewed + high strength
    milestones.append({
        "title": "Master 10 concepts",
        "progress": min(100, mastered * 10),
        "dueDate": "This week",
    })

    # 2. Complete today's reviews
    today_done = len(today_logs)
    today_target = today_done + len(recommendations)
    if enabled and today_target:
        milestones.append({
            "title": f"Complete today's reviews ({today_done}/{today_target})",
            "progress": round(today_done / today_target * 100),
            "dueDate": "Today",
        })

    # 3. Review all topics at least once
    total_topics = len(nodes)
    reviewed_count = len(reviewed_nodes)
    milestones.append({
        "title": f"Review all {total_topics} topics",
        "progress": round(reviewed_count / total_topics * 100) if total_topics > 0 else 0,
        "dueDate": "This week",
    })

    # ── Stats ───────────────────────────────────────────────
    scores = [log.score for log in week_logs if log.score is not None]
    avg_quiz = round(sum(scores) / len(scores) * 100) if scores else 0

    weekly_reviews = len(week_logs)
    stats = {
        "totalReviews": weekly_reviews,
        "completed": len(today_logs),
        "remainingMinutes": minutes,
        "avgScore": avg_quiz,
    }

    return {
        "upcoming": [{"concept": n.label, "nextReviewAt": n.next_review_at.isoformat() + "Z"}
                     for n in scheduled],
        "manualRequired": not enabled,
        "recommendations": recommendations,
        "weekSchedule": week_schedule,
        "milestones": milestones,
        "stats": stats,
    }


def _empty_plan() -> Dict:
    return {
        "recommendations": [],
        "weekSchedule": [
            {"day": d, "sessions": 0, "completed": 0, "reviews": [], "total": 0}
            for d in ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        ],
        "milestones": [
            {"title": "Upload your first document", "progress": 0, "dueDate": "Today"}
        ],
        "stats": {"totalReviews": 0, "completed": 0, "remainingMinutes": 0, "avgScore": 0},
    }
