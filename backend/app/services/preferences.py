from typing import Literal

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import UserSettings


class PreferencesPayload(BaseModel):
    dailyReminders: bool = True
    autoStudyPlans: bool = True
    smartConnections: bool = True
    studyDuration: Literal["15 minutes", "30 minutes", "45 minutes", "60 minutes"] = "30 minutes"
    decayAlerts: bool = True
    aiInsights: bool = True
    weeklyReport: bool = False


async def preferences_for(db: AsyncSession, user_id: str) -> PreferencesPayload:
    row = (await db.execute(select(UserSettings).where(UserSettings.user_id == user_id))).scalar_one_or_none()
    values = dict(row.preferences or {}) if row else {}
    if values.get("studyDuration") not in {"15 minutes", "30 minutes", "45 minutes", "60 minutes"}:
        values.pop("studyDuration", None)
    return PreferencesPayload(**values)
