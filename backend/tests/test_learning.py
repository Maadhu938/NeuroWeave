from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Row
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, MagicMock, patch

from app.api.notifications import get_notifications
from app.api.review import submit_review, SubmitAnswerRequest
from app.services import insights, llm, nama, planner
from app.services.preferences import PreferencesPayload


def result(rows):
    response = MagicMock()
    response.scalars.return_value.all.return_value = rows
    response.all.return_value = rows
    return response


def database(*responses):
    return Row(execute=AsyncMock(side_effect=responses), add=MagicMock(), commit=AsyncMock())


class LearningTests(IsolatedAsyncioTestCase):
    async def plan(self, automatic=True, manual=False):
        nodes = [Row(id=i, label=str(i), strength=0.1, review_count=int(i == 0), last_reviewed=None, next_review_at=datetime.utcnow()+timedelta(days=1) if i==0 else None) for i in range(4)]
        logs = [Row(node_id=0, reviewed_at=datetime.utcnow(), score=0.8)]
        prefs = PreferencesPayload(studyDuration="15 minutes", autoStudyPlans=automatic)
        with patch.object(
            planner, "preferences_for", AsyncMock(return_value=prefs)
        ):
            return await planner.get_study_plan_data(database(result(nodes), result(logs)), "student", manual, 330)

    async def test_plan_excludes_completed_and_respects_budget(self):
        plan = await self.plan()
        self.assertEqual([item["concept"] for item in plan["recommendations"]], ["1"])
        self.assertEqual(plan["stats"]["remainingMinutes"], 15)
        self.assertEqual(plan["stats"]["avgScore"], 80)
        self.assertTrue(all(day["total"] <= 15 for day in plan["weekSchedule"]))

    async def test_week_overview_only_counts_logged_reviews(self):
        plan = await self.plan()
        week = plan["weekSchedule"]
        self.assertEqual(sum(d["completed"] for d in week), 1)
        self.assertEqual(sum(d["sessions"] for d in week), 1)
        self.assertEqual([r for d in week for r in d["reviews"]], [{"concept": "0", "score": 80}])
        self.assertTrue(plan["recommendations"])

    async def test_manual_plan(self):
        self.assertFalse((await self.plan(False))["recommendations"])
        self.assertTrue((await self.plan(False, True))["recommendations"])

    async def test_forecast_does_not_invent_reviews(self):
        response = MagicMock()
        response.scalar_one_or_none.return_value = Row(strength=0.7, last_reviewed=datetime.utcnow(), review_count=2)
        curve = await nama.decay_curve(database(response), "SQL", "student")
        self.assertEqual(len(curve), 31)
        self.assertEqual(curve[0]["strength"], 0.7)
        self.assertEqual(curve[0]["reviewCount"], 2)
        self.assertFalse(any(point["reviewed"] for point in curve))
        self.assertLess(curve[-1]["strength"], curve[0]["strength"])

    async def test_streak_stops_at_gap(self):
        today = datetime.utcnow().date()
        db = database(result([(today,), (today - timedelta(days=2),)]))
        self.assertEqual(await insights._compute_streak(db, "student"), 1)

    def test_review_timing_accepts_database_and_aware_timestamps(self):
        for value in (datetime.utcnow(), datetime.now(timezone.utc)):
            self.assertEqual(insights._review_timing(value), "Due now")

    async def test_notifications_obey_preferences(self):
        prefs = PreferencesPayload(dailyReminders=False, decayAlerts=False, aiInsights=False, weeklyReport=True)
        count = MagicMock()
        count.scalar_one.return_value = 3
        db = database(result([Row(strength=0, last_reviewed=None, review_count=0, next_review_at=None)]), result([]), count)
        with patch("app.api.notifications.preferences_for", AsyncMock(return_value=prefs)):
            data = await get_notifications({"uid": "student"}, db)
        self.assertEqual([item["id"] for item in data["notifications"]], ["weekly"])

    async def test_first_review_uses_actual_score(self):
        for score in (0, .8, 1):
            node = Row(id=1, quiz_score=0, review_count=0, excellent_streak=0)
            response = MagicMock()
            response.scalar_one_or_none.return_value = node
            data = await submit_review(SubmitAnswerRequest(concept="SQL", score=score),
                                       {"uid": "student"}, database(response))
            self.assertEqual(data["newStrength"], round(score * 100))
            self.assertEqual(data["nextReviewAt"], node.next_review_at.isoformat() + "Z")

    def test_schedule_and_decay(self):
        now = datetime.utcnow()
        node = Row(review_count=0, excellent_streak=0)
        for score, minutes in [(0,10),(.2,10),(.4,60),(.6,360),(.8,1440)]:
            nama.apply_review(node, score, now)
            self.assertEqual(node.next_review_at-now, timedelta(minutes=minutes))
        for days in (3,7,14,30,30):
            nama.apply_review(node, 1, now)
            self.assertEqual(node.next_review_at-now, timedelta(days=days))
        node.strength = .8
        nama.apply_review(node, 0, now)
        self.assertEqual(node.strength, .32)
        self.assertEqual(node.excellent_streak, 0)
        later = now + timedelta(days=3)
        decayed = nama.current_strength(node, later)
        self.assertLess(decayed, .32)
        nama.apply_review(node, 1, later)
        self.assertAlmostEqual(node.strength, .4 * decayed + .6, places=5)

    async def test_backfill_replays_scores_and_preserves_history(self):
        now = datetime.utcnow()
        old = Row(id=1, user_id="student", review_count=1, strength=.53, excellent_streak=0)
        logs = MagicMock()
        logs.scalars.return_value = [Row(node_id=1, user_id="student", score=0, reviewed_at=now)]
        db = database(result([old]), logs)
        db.flush = AsyncMock()
        await nama.backfill_reviews(db)
        self.assertEqual(old.strength, 0)
        self.assertEqual(old.next_review_at, now + timedelta(minutes=10))
        self.assertEqual(old.review_count, 1)
        db.add.assert_not_called()

    async def test_failed_topic_returns_same_day(self):
        now = datetime.utcnow()
        node = Row(id=1, label="SQL", review_count=0, excellent_streak=0)
        nama.apply_review(node, 0, now-timedelta(minutes=11))
        log = Row(node_id=1, reviewed_at=node.last_reviewed, score=0)
        with patch.object(planner, "preferences_for", AsyncMock(return_value=PreferencesPayload())):
            plan = await planner.get_study_plan_data(database(result([node]), result([log])), "student")
        self.assertEqual(plan["recommendations"][0]["concept"], "SQL")
        self.assertEqual(plan["upcoming"], [])

    async def test_missing_provider_never_grades_self_assessment(self):
        with patch.object(llm, "settings", Row(groq_api_key="")):
            self.assertEqual(await llm.generate_quiz_llm("SQL", "SELECT"), [])


    async def test_quiz_commit_then_plan(self):
        node = Row(id=1, label="Flutter", quiz_score=0, review_count=0, strength=0, excellent_streak=0)
        response = MagicMock()
        response.scalar_one_or_none.return_value = node
        db = database(response, result([]), result([]))
        saved = await submit_review(SubmitAnswerRequest(concept="Flutter", score=1),
                                    {"uid": "student"}, db)
        db.commit.assert_awaited_once()
        self.assertGreater(saved["newStrength"], 0)
        log = db.add.call_args.args[0]
        log.reviewed_at = datetime.utcnow()
        with patch.object(
            planner, "preferences_for", AsyncMock(return_value=PreferencesPayload())
        ):
            plan = await planner.get_study_plan_data(database(result([node]), result([log])), "student", True, 330)
        self.assertEqual(plan["recommendations"], [])
        self.assertEqual(plan["stats"]["completed"], 1)
        self.assertEqual(plan["stats"]["avgScore"], 100)

    async def test_summary_uses_saved_notes_with_no_keyword_matches(self):
        from app.api.ask import ask_brain, AskRequest
        nodes = [Row(label="Flutter", content="Flutter uses Dart."), Row(label="Hive", content="Hive stores data.")]
        with patch.object(llm, "settings", Row(groq_api_key="test", groq_model="openai/gpt-oss-120b")), patch.object(
            llm, "_safe_chat_completion", AsyncMock(return_value="summary")
        ) as chat:
            await ask_brain(AskRequest(question="Summarize my uploaded knowledge"),
                            {"uid": "student"}, database(result(nodes)))
        prompt = chat.call_args.args[1][-1]["content"]
        self.assertIn("Flutter uses Dart.", prompt)
        self.assertIn("Hive stores data.", prompt)
        self.assertIn("Summarize my uploaded knowledge", prompt)

    async def test_provider_error_stays_in_logs(self):
        from app.services import ingestion, embedding
        warnings = set()
        with patch.object(ingestion, "embed_batch", side_effect=embedding.EmbeddingError("Hugging Face HTTP 402")), self.assertLogs(ingestion.logger) as logs:
            await ingestion.vectors_for({"dart":"Dart"}, {"dart":"Dart language"}, warnings)
        self.assertIn("402", logs.output[0])
        self.assertEqual(warnings, {"Some topics are searchable by keyword only."})
