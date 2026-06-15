from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    APP_NAME: str = "产业园物业-能耗账单校验系统"
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8008
    FRONTEND_URL: str = "http://localhost:3008"
    API_PREFIX: str = "/api"
    
    DATABASE_URL: str = "sqlite:///./data/energy_bills.db"
    
    CORS_ORIGINS: List[str] = [
        "http://localhost:3008",
        "http://127.0.0.1:3008",
    ]
    
    SECRET_KEY: str = "energy-bill-audit-secret-key-2024"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    
    UPLOAD_DIR: str = "./uploads"
    EXPORT_DIR: str = "./exports"
    
    class Config:
        env_file = ".env"


settings = Settings()
