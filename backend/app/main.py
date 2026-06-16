import os
from pathlib import Path
from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.response import Template

from app.config import CORS_ORIGINS, BACKEND_PORT, DB_PATH
from app.database import Base, engine, SessionLocal
from app.seed import init_db, seed_users, seed_sample_dispatches
from app.routers import auth_router, dispatch_router, queue_router, batch_router, audit_router

BASE_DIR = Path(__file__).resolve().parent.parent
data_dir = BASE_DIR / "data"
data_dir.mkdir(exist_ok=True)


def create_app() -> Litestar:
    init_db()

    db = SessionLocal()
    try:
        seed_users(db)
        seed_sample_dispatches(db)
    finally:
        db.close()

    cors_config = CORSConfig(
        allow_origins=CORS_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )

    app = Litestar(
        route_handlers=[
            auth_router,
            dispatch_router,
            queue_router,
            batch_router,
            audit_router,
        ],
        cors_config=cors_config,
        openapi_config=OpenAPIConfig(
            title="职业技能学校实习派遣单管理系统 API",
            version="1.0.0",
            path="/docs",
        ),
    )
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=BACKEND_PORT,
        reload=True,
    )
