import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from asyncpg import PostgresError
from sqlalchemy.exc import DBAPIError, TimeoutError as PoolTimeout

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.services.nama import backfill_reviews

from app.config import settings
from app.database import engine, Base
from app.models import models  # noqa: F401 — registers models with Base.metadata
from app.api import dashboard, insights, knowledge_graph, upload, study_planner, ask, memory, metrics, review, settings as settings_api, notifications


_MIGRATION_TABLES = ("knowledge_nodes", "knowledge_edges", "review_logs", "upload_records")
_DB_ERRORS = (OSError, asyncio.TimeoutError, PoolTimeout, DBAPIError, PostgresError)
logger = logging.getLogger("uvicorn.error")


async def initialize_database():
    # Startup: create tables & enable pgvector
    async with engine.begin() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(text(
            "ALTER TABLE knowledge_nodes ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMP, "
            "ADD COLUMN IF NOT EXISTS excellent_streak INTEGER NOT NULL DEFAULT 0"
        ))
        # Migration: add user_id columns if missing (for existing databases)
        for table in _MIGRATION_TABLES:
            await conn.execute(text(
                "DO $$ BEGIN "
                f'ALTER TABLE "{table}" ADD COLUMN user_id VARCHAR(128); '
                "EXCEPTION WHEN duplicate_column THEN NULL; "
                "END $$;"
            ))
            await conn.execute(text(
                f'CREATE INDEX IF NOT EXISTS "ix_{table}_user_id" ON "{table}"(user_id)'
            ))
        async with AsyncSession(bind=conn) as session:
            await backfill_reviews(session)
            await session.commit()


async def connect_database(app: FastAPI):
    delay = 3
    while True:
        try:
            await initialize_database()
        except _DB_ERRORS as exc:
            cause = getattr(exc, "orig", exc)
            code = getattr(cause, "sqlstate", None) or getattr(cause, "winerror", None)
            if "tenant/user" in str(cause).lower() or "tenant or user" in str(cause).lower():
                app.state.database_hint = (
                    "Supabase could not match the project. Check project status and copy "
                    "the Session pooler host and username from Connect into backend/.env, "
                    "then restart the backend."
                )
                delay = 30
            else:
                app.state.database_hint = "Check backend/.env, database access and connectivity."
            logger.warning(
                "Database unavailable (%s, code %s). %s Retrying in %d seconds.",
                type(cause).__name__, code or "unknown", app.state.database_hint, delay,
            )
            await asyncio.sleep(delay)
            delay = min(delay * 2, 30)
        else:
            app.state.database_ready = True
            logger.info("Database connected and schema ready.")
            return


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.database_ready = False
    app.state.database_hint = "Connecting to database."
    task = asyncio.create_task(connect_database(app))
    try:
        yield
    finally:
        task.cancel()
        try:
            with suppress(asyncio.CancelledError):
                await task
        finally:
            app.state.database_ready = False
            await engine.dispose()


app = FastAPI(
    title="Neuroweave API",
    description="AI-powered adaptive learning backend",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None,
)

@app.middleware("http")
async def wait_for_database(request: Request, call_next):
    if (request.url.path.startswith("/api/") and request.method != "OPTIONS"
            and not request.app.state.database_ready):
        return JSONResponse(
            status_code=503,
            content={"detail": "Database unavailable. The server is reconnecting. Please try again shortly."},
            headers={"Retry-After": "5"},
        )
    return await call_next(request)


# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Keep diagnostic details in server logs only."""
    import logging
    logging.getLogger("neuroweave").exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})

# Register routes
app.include_router(dashboard.router)
app.include_router(insights.router)
app.include_router(knowledge_graph.router)
app.include_router(upload.router)
app.include_router(study_planner.router)
app.include_router(ask.router)
app.include_router(memory.router)
app.include_router(metrics.router)
app.include_router(review.router)
app.include_router(settings_api.router)
app.include_router(notifications.router)


@app.get("/health")
@app.head("/health")
async def health():
    if app.state.database_ready:
        try:
            async with engine.connect() as connection:
                await asyncio.wait_for(connection.execute(text("SELECT 1")), timeout=3)
            return {"status": "ok", "database": "connected"}
        except _DB_ERRORS:
            pass
    status = {"status": "degraded", "database": "unavailable"}
    if settings.environment != "production" and not app.state.database_ready:
        status["detail"] = app.state.database_hint
    return JSONResponse(status_code=503, content=status)


@app.get("/live")
async def live():
    return {"status": "running"}
