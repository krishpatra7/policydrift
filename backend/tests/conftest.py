"""Force the stub LLM provider for the whole test session, regardless of what
LLM_PROVIDER is set to in the developer's local .env. Must run before any test
module imports app.main (which caches Settings via get_settings()'s
lru_cache), so this is plain module-level code, not a fixture.
"""

import os

os.environ["LLM_PROVIDER"] = "stub"

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Import app.db.models (not just app.db.base) so every ORM table is
# registered on Base.metadata before create_all runs below.
from app.db import models as db_models  # noqa: F401
from app.db.base import Base
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def db_session():
    """Hermetic per-test database: a fresh in-memory SQLite instance with all
    tables created, wired in as the FastAPI `get_db` dependency for the
    duration of the test. No test needs a real PostgreSQL server. Yields the
    sessionmaker so tests can open their own sessions (e.g. to assert on rows
    directly, bypassing the HTTP layer).
    """
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestingSessionLocal
    finally:
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
