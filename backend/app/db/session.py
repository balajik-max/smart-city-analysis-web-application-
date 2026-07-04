from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

settings = get_settings()

# Convert plain psycopg driver URL to asyncpg for the async engine.
_async_url = settings.database_url.replace("postgresql+psycopg", "postgresql+asyncpg").replace(
    "postgresql://", "postgresql+asyncpg://"
)

engine = create_async_engine(_async_url, echo=False, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session
