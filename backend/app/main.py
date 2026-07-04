from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.ai.router import router as ai_router
from app.auth.router import router as auth_router
from app.ingestion.router import router as datasets_router
from app.query.activity_router import router as activity_router
from app.query.dashboard_router import router as dashboard_router
from app.query.review_router import router as review_router
from app.query.router import router as features_router

settings = get_settings()

app = FastAPI(title="Davangere Smart Urban Survey & Architecture Dashboard")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(datasets_router)
app.include_router(features_router)
app.include_router(dashboard_router)
app.include_router(review_router)
app.include_router(activity_router)
app.include_router(ai_router)
app.include_router(auth_router)


@app.get("/healthz")
async def healthz() -> dict:
    return {"status": "ok"}
