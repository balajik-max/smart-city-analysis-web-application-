from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Database
    database_url: str = "postgresql+psycopg://davangere:davangere@localhost:5432/davangere"

    # Auth
    jwt_secret_key: str = "change-me-in-env"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24

    # Object storage (S3-compatible / MinIO)
    s3_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = "davangere"
    s3_secret_key: str = "davangere123"
    s3_bucket: str = "davangere-datasets"
    s3_region: str = "us-east-1"

    # AI
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5"

    # App
    environment: str = "development"
    cors_origins: str = "http://localhost:5173"

    # Infrastructure health score (configurable weighted formula, see /dashboard/health-score)
    health_score_weight_resolution_rate: float = 0.4
    health_score_weight_low_severity_backlog: float = 0.35
    health_score_weight_resolution_speed: float = 0.25
    health_score_resolution_target_hours: float = 168.0  # 1 week = "fast" resolution baseline


@lru_cache
def get_settings() -> Settings:
    return Settings()
