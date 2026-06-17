from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "客服呼叫中心-批量导入后校验升级投诉单系统"
    app_port: int = 8006
    cors_origins: List[str] = [
        "http://localhost:3006",
        "http://127.0.0.1:3006",
    ]
    database_url: str = "sqlite:///./data/app.db"
    secret_key: str = "super-secret-key-for-jwt-signing-change-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440


settings = Settings()
