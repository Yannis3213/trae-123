from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from routes import auth_router, order_router, import_router


cors_config = CORSConfig(
    allow_origins=[
        "http://localhost:3004",
        "http://127.0.0.1:3004",
    ],
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    expose_headers=["*"],
    max_age=3600,
)


@get("/api/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": "仓储配送中心-批量导入后校验退货入库单系统",
        "version": "1.0.0"
    }


app = Litestar(
    route_handlers=[health_check, auth_router, order_router, import_router],
    cors_config=cors_config,
    openapi_config=OpenAPIConfig(
        title="仓储配送中心-批量导入后校验退货入库单系统 API",
        version="1.0.0",
        description="退货入库单责任链审批系统后端接口",
    ),
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app:app",
        host="0.0.0.0",
        port=8004,
        reload=True
    )
