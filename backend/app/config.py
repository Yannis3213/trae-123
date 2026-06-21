from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "农业合作社-月底集中处理采收记录系统"
    db_path: str = "backend/data/harvest.db"
    cors_origins: list[str] = ["http://localhost:3004", "http://127.0.0.1:3004"]
    backend_port: int = 8004
    frontend_port: int = 3004

    class Config:
        env_file = ".env"


settings = Settings()
