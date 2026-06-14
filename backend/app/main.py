from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.config.csrf import CSRFConfig
from litestar.openapi import OpenAPIConfig
from litestar.openapi.plugins import SwaggerPlugin, RedocPlugin
from litestar.logging import LoggingConfig
from contextlib import asynccontextmanager

from app.config import settings
from app.database import init_db, get_db
from app.controllers import api_router
from app.middleware import AuthMiddleware
from app.services.auth_service import AuthService
from app.services.state_service import StateService


@asynccontextmanager
async def lifespan(app: Litestar):
    await init_db()

    async for db in get_db():
        await AuthService.init_default_users(db)
        await StateService.check_overdue_appointments(db)
        await db.commit()
        break

    yield


cors_config = CORSConfig(
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    max_age=3600
)

openapi_config = OpenAPIConfig(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="行政后勤中心-批量导入后校验访客预约系统",
    servers=[{"url": f"http://localhost:{settings.BACKEND_PORT}"}],
    plugins=[SwaggerPlugin(), RedocPlugin()]
)

logging_config = LoggingConfig(
    loggers={
        "app": {
            "level": "INFO",
            "handlers": ["queue_listener"]
        }
    }
)


@get("/api/v1/health", summary="健康检查")
async def health_check() -> dict:
    return {"status": "healthy", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@get("/api/v1/config", summary="获取系统配置")
async def get_config() -> dict:
    from app.services.permissions import (
        Role, AppointmentStatus, Operation, EvidenceType, ExceptionType
    )

    return {
        "roles": [{"value": r, "label": Role.get_role_name(r)} for r in Role],
        "statuses": [{"value": s, "label": AppointmentStatus.get_status_name(s)} for s in AppointmentStatus],
        "operations": [o for o in Operation],
        "evidence_types": [e for e in EvidenceType],
        "exception_types": [e for e in ExceptionType]
    }


app = Litestar(
    route_handlers=[health_check, get_config, api_router],
    cors_config=cors_config,
    openapi_config=openapi_config,
    logging_config=logging_config,
    middleware=[AuthMiddleware],
    lifespan=lifespan,
    debug=True
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=settings.BACKEND_HOST,
        port=settings.BACKEND_PORT,
        reload=True
    )
