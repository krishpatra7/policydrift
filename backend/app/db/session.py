"""Engine/session wiring for the FastAPI DB dependency.

Tests never import the module-level `engine`/`SessionLocal` bound to
DATABASE_URL — they override `get_db` via `app.dependency_overrides` with a
session bound to a temporary SQLite database instead, so no test requires a
real PostgreSQL server. See tests/conftest.py.
"""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
