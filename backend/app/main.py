import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig

from app.core.config import CORS_ORIGINS, APP_HOST, APP_PORT
from app.core.security import AuthMiddleware
from app.api.auth_api import auth_router
from app.api.user_api import user_router
from app.api.order_api import order_router


@get("/health", tags=["系统"])
async def health() -> dict:
    return {"status": "ok", "service": "证券营业部-月底集中处理交易核查单系统"}


@get("/", tags=["系统"])
async def index() -> dict:
    return {
        "name": "证券营业部-月底集中处理交易核查单系统",
        "version": "1.0.0",
        "docs": "/schema",
        "health": "/health",
    }


cors_config = CORSConfig(
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
)


app = Litestar(
    route_handlers=[health, index, auth_router, user_router, order_router],
    cors_config=cors_config,
    middleware=[AuthMiddleware],
    openapi_config=OpenAPIConfig(
        title="证券营业部交易核查单系统 API",
        version="1.0.0",
        description="理财顾问、合规专员、营业部经理分工处理月底交易核查单的后台接口",
    ),
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=APP_HOST, port=APP_PORT, reload=True)
