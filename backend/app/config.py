from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "访客预约系统"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"

    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8006

    FRONTEND_URL: str = "http://localhost:3006"

    DATABASE_URL: str = "sqlite+aiosqlite:///./data/visitor_appointment.db"

    CORS_ORIGINS: List[str] = ["http://localhost:3006"]

    SECRET_KEY: str = "visitor-appointment-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    BATCH_IMPORT_TEMP_DIR: str = "./data/batch_imports"

    APPOINTMENT_TIMEOUT_HOURS: int = 24
    REVIEW_TIMEOUT_HOURS: int = 48


settings = Settings()
