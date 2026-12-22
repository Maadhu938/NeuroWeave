import json
import unittest
from types import SimpleNamespace as Row
from unittest.mock import AsyncMock, patch

from app.services import llm


def question(stem, options=None):
    return dict(question=stem, options=options or ["S3", "EC2", "RDS", "Lambda"],
                correctIndex=0, explanation="S3 provides object storage.")


def response(**data):
    return Row(choices=[Row(message=Row(content=json.dumps(data)))])


class QuizQualityTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.create = AsyncMock()
        client = Row(chat=Row(completions=Row(create=self.create)))
        for mock in (patch.object(llm, "_get_client", return_value=client),
                     patch.object(llm, "settings", Row(groq_api_key="test", groq_model="openai/gpt-oss-120b"))):
            mock.start()
            self.addCleanup(mock.stop)
        self.notes = "AWS services\nS3 provides object storage.\nEC2 provides virtual machines."

    def test_source_navigation_and_positional_choices(self):
        for stem in [
            "In the feature comparison, which column corresponds to AWS?",
            "Which module covers AWS?",
            "On which line is AWS defined?",
            "Which page number contains AWS?",
            "Which chapter is AWS discussed in?",
        ]:
            with self.subTest(stem=stem):
                self.assertIsNone(llm._quiz_candidate(question(stem)))
        for options in [["First column", "Second column", "Third column", "Fourth column"],
                        ["Module I", "Module II", "Module III", "Module IV"]]:
            self.assertIsNone(llm._quiz_candidate(question("Where does AWS belong?", options)))

    def test_technical_terms_are_allowed(self):
        for stem in ["Which Python module handles JSON?", "Which column uniquely identifies a row?",
                     "Which line of code creates a list?"]:
            self.assertIsNotNone(llm._quiz_candidate(question(stem)))

    async def test_all_selected_sizes(self):
        for size in (3, 5, 7, 10):
            with self.subTest(size=size):
                items = [question(f"Scenario {i}: choose the service.") for i in range(size)]
                self.create.side_effect = [response(questions=items), response(answers=[0] * size)]
                self.assertEqual(await llm.generate_quiz_llm("AWS", self.notes, size), items)

    async def test_replaces_trivia_and_wrong_keys_without_losing_accepted_questions(self):
        first = question("What does a team use to store objects?")
        trivia = question("What appears immediately after the title?")
        wrong = question("Which service provides virtual machines?")
        second = question("What is unsuitable for running a virtual machine?")
        third = question("A team needs object storage instead of compute. Which service fits?")
        self.create.side_effect = [
            response(questions=[first, trivia, wrong]), response(answers=[0, -1, 1]),
            response(questions=[second, third]), response(answers=[0, 0]),
        ]
        self.assertEqual(await llm.generate_quiz_llm("AWS", self.notes, 3), [first, second, third])
        calls = [call.kwargs["messages"] for call in self.create.await_args_list]
        review = json.loads(calls[1][1]["content"])
        self.assertEqual(review["material"], self.notes)
        self.assertEqual(set(review["candidates"][0]), {"question", "options"})
        self.assertIn("Generate 2 fresh questions", calls[2][0]["content"])
        self.assertIn(first["question"], json.loads(calls[3][1]["content"])["alreadyAccepted"])

    async def test_never_returns_partial_or_duplicate_quiz(self):
        good = question("Which service stores objects?")
        bad = question("In which module is AWS taught?")
        self.create.side_effect = [
            response(questions=[good, good, bad]), response(answers=[0]),
            response(questions=[good, bad]), response(questions=[bad, bad]),
        ]
        self.assertEqual(await llm.generate_quiz_llm("AWS", self.notes, 3), [])
        self.assertEqual(self.create.await_count, 4)

    async def test_reviewer_must_supply_valid_indices(self):
        self.create.side_effect = [
            response(questions=[question("Which service stores objects?")]), response(answers=[False]),
            response(questions=[question("Which service stores photos as objects?")]), response(answers=[0, 1]),
            response(questions=[]),
        ]
        self.assertEqual(await llm.generate_quiz_llm("AWS", self.notes, 1), [])
