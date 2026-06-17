from __future__ import annotations

import sys
import asyncio
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent.parent))

from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig
from litestar.events import listener

from app.routes.after_sale import after_sale_router
from app.routes.auth import auth_router
from app.database import init_db

cors_config = CORSConfig(
    allow_origins=["http://localhost:3006"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-User-Role"],
    allow_credentials=True,
)


@listener("startup")
async def on_startup() -> None:
    await init_db()


def create_app() -> Litestar:
    app = Litestar(
        route_handlers=[after_sale_router, auth_router],
        cors_config=cors_config,
        openapi_config=OpenAPIConfig(
            title="社区团购平台-月底集中处理售后工单 API",
            version="1.0.0",
        ),
        listeners=[on_startup],
    )
    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8006, reload=True)
