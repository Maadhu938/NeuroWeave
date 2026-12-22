from unittest import TestCase
from unittest.mock import AsyncMock, patch

from asyncpg.exceptions import InternalServerError
from fastapi.testclient import TestClient

from app import main


class StartupTests(TestCase):
    def test_pooler_error_keeps_server_live_and_api_unavailable(self):
        error = InternalServerError("(ENOTFOUND) tenant/user postgres.private_ref not found")
        origin = main.settings.origins[0]
        with patch.object(main, "initialize_database", side_effect=error), \
                self.assertLogs("uvicorn.error", level="WARNING") as logs, \
                TestClient(main.app) as client:
            self.assertEqual(client.get("/live").status_code, 200)
            health = client.get("/health")
            self.assertEqual(health.status_code, 503)
            self.assertNotIn("private_ref", health.text)
            response = client.get("/api/dashboard", headers={"Origin": origin})
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.headers["access-control-allow-origin"], origin)
            self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertIn("Session pooler", logs.output[0])
        self.assertNotIn("private_ref", logs.output[0])

    def test_retry_recovers_without_restart(self):
        with patch.object(main, "initialize_database", side_effect=[OSError(), None]) as init, \
                patch.object(main.asyncio, "sleep", new_callable=AsyncMock) as sleep, \
                patch.object(main, "engine") as engine, TestClient(main.app) as client:
            engine.dispose = AsyncMock()
            engine.connect.return_value.__aenter__.return_value.execute = AsyncMock()
            self.assertEqual(client.get("/health").json()["database"], "connected")
            self.assertEqual(init.await_count, 2)
            sleep.assert_any_await(3)
