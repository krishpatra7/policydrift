"""Persistence layer.

PostgreSQL-backed persistence, wired in Phase 6. `base.py` holds the
declarative Base, `models.py` the ORM models, `session.py` the engine/session
factory and FastAPI dependency. Alembic (backend/alembic/) owns schema
migrations; application code never calls `Base.metadata.create_all` outside
of tests.
"""
