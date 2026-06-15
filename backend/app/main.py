import os
from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.openapi.spec import Contact
from litestar.status_codes import HTTP_200_OK

from .config import settings
from .database import Base, engine, SessionLocal
from .controllers import api_router
from .services import init_demo_data


@get("/health")
async def health_check() -> dict:
    return {"status": "ok", "app": settings.APP_NAME}


def create_tables():
    os.makedirs(os.path.join(os.path.dirname(__file__), "..", "data"), exist_ok=True)
    Base.metadata.create_all(bind=engine)


def on_startup():
    create_tables()
    db = SessionLocal()
    try:
        init_demo_data(db)
    finally:
        db.close()


cors_config = CORSConfig(
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    max_age=3600,
)

openapi_config = OpenAPIConfig(
    title=settings.APP_NAME,
    version="1.0.0",
    contact=Contact(name="社区健身房", email="support@gym.local"),
    path="/api/schema",
)

app = Litestar(
    route_handlers=[health_check, api_router],
    cors_config=cors_config,
    openapi_config=openapi_config,
    on_startup=[on_startup],
    debug=True,
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.BACKEND_HOST,
        port=settings.BACKEND_PORT,
        reload=True,
    )
