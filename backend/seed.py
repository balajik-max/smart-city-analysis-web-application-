"""Seed the database with two test users (one admin, one architect).

Run inside the api container or a venv with DATABASE_URL pointed at the
target database:

    python seed.py
"""
import bcrypt
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import User

SEED_USERS = [
    {"name": "Admin User", "email": "admin@davangere.gov.in", "password": "AdminPass123!", "role": "admin"},
    {"name": "Architect User", "email": "architect@davangere.gov.in", "password": "ArchPass123!", "role": "architect"},
]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def main() -> None:
    settings = get_settings()
    engine = create_engine(settings.database_url)

    with Session(engine) as session:
        for u in SEED_USERS:
            existing = session.execute(select(User).where(User.email == u["email"])).scalar_one_or_none()
            if existing:
                print(f"Skipping existing user: {u['email']}")
                continue
            user = User(
                name=u["name"],
                email=u["email"],
                password_hash=hash_password(u["password"]),
                role=u["role"],
            )
            session.add(user)
            print(f"Created user: {u['email']} ({u['role']})")
        session.commit()


if __name__ == "__main__":
    main()
