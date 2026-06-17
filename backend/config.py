from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SECRET_KEY: str = "news-editorial-center-secret-key-2024"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    DATABASE_URL: str = "data/manuscripts.db"
    FRONTEND_ORIGIN: str = "http://localhost:3008"
    BACKEND_PORT: int = 8008

    class Config:
        env_file = ".env"


settings = Settings()
