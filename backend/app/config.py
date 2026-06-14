from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    APP_NAME: str = "冷链物流仓-月底集中处理冷链出库单系统"
    BACKEND_PORT: int = 8010
    FRONTEND_PORT: int = 3010
    FRONTEND_URL: str = "http://localhost:3010"
    BACKEND_URL: str = "http://localhost:8010"

    CORS_ORIGINS: List[str] = [
        "http://localhost:3010",
        "http://127.0.0.1:3010",
    ]

    DATABASE_URL: str = "sqlite:///./cold_chain.db"
    UPLOAD_DIR: str = "./uploads"

    SECRET_KEY: str = "cold-chain-secret-key-2024"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    class Config:
        env_file = ".env"


settings = Settings()
