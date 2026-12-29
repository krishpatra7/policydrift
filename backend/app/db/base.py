from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Declarative base for all ORM models. Alembic's env.py targets this
    class's metadata for autogenerate.
    """
