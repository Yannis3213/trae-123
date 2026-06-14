import os
from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig, OpenAPIController

from app.config import settings
from app.database import init_db
from app.routes import api_router


cors_config = CORSConfig(
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
)


class MyOpenAPIController(OpenAPIController):
    path = "/api/docs"


openapi_config = OpenAPIConfig(
    title=settings.APP_NAME,
    version="1.0.0",
    openapi_controller=MyOpenAPIController,
)


app = Litestar(
    route_handlers=[api_router],
    cors_config=cors_config,
    openapi_config=openapi_config,
    on_startup=[init_db],
    debug=True,
)


if __name__ == "__main__":
    import uvicorn
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.BACKEND_PORT,
        reload=True
    )
