from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./water_repair.db"
    SECRET_KEY: str = "water-repair-secret-key-2024-dev"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    BACKEND_PORT: int = 8002
    FRONTEND_URL: str = "http://localhost:3002"
    CORS_ORIGINS: List[str] = [
        "http://localhost:3002",
        "http://127.0.0.1:3002",
    ]

    class Config:
        env_file = ".env"


settings = Settings()
