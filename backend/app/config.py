from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "社区健身房器械巡检系统"
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8008
    FRONTEND_ORIGIN: str = "http://localhost:3008"
    DATABASE_URL: str = "sqlite:///./data/inspection.db"
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7


settings = Settings()
