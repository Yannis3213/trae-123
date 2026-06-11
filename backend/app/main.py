from contextlib import asynccontextmanager
from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.openapi.spec import Contact, License

from app.core.config import settings
from app.core.database import init_db
from app.api import inspections_router, attachments_router, records_router, AuthController, UsersController


@asynccontextmanager
async def lifespan(app: Litestar):
    await init_db()
    yield


@get("/health", tags=["健康检查"])
async def health_check() -> dict:
    return {"status": "ok", "version": settings.APP_VERSION}


cors_config = CORSConfig(
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

openapi_config = OpenAPIConfig(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="畜牧养殖场养殖巡检单管理系统 API",
    contact=Contact(name="Dev Team", email="dev@example.com"),
    license=License(name="MIT", identifier="MIT"),
    enabled=True,
)


def create_app() -> Litestar:
    app = Litestar(
        route_handlers=[
            health_check,
            AuthController,
            UsersController,
            inspections_router,
            attachments_router,
            records_router,
        ],
        cors_config=cors_config,
        openapi_config=openapi_config,
        lifespan=[lifespan],
        debug=True,
    )
    return app


app = create_app()


def dev() -> None:
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=settings.PORT,
        reload=True,
    )


if __name__ == "__main__":
    dev()
