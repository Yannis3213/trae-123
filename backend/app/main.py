import sys
from pathlib import Path
from litestar import Litestar, get
from litestar.config.cors import CORSConfig
from litestar.di import Provide
from litestar.openapi import OpenAPIConfig
from litestar.openapi.spec import Contact
from litestar.status_codes import HTTP_200_OK
from litestar.exceptions import HTTPException
from litestar.response import Response

from .database import Base, engine, SessionLocal, get_db
from .auth import jwt_auth
from .routers.api import api_router

FRONTEND_PORT = 3106
BACKEND_PORT = 8106

cors_config = CORSConfig(
    allow_origins=[
        f"http://localhost:{FRONTEND_PORT}",
        f"http://127.0.0.1:{FRONTEND_PORT}",
        f"http://0.0.0.0:{FRONTEND_PORT}",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
    expose_headers=["*"],
)


@get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "vocational-equipment-borrow", "port": BACKEND_PORT}


def create_app() -> Litestar:
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        from .models import User
        from .seed import seed_data, init_db
        existing = db.query(User).count()
        if existing == 0:
            init_db()
            from .database import SessionLocal as SL
            db2 = SL()
            try:
                seed_data(db2)
            finally:
                db2.close()
            print(f"[INIT] 数据库已初始化，样例数据已导入，端口 {BACKEND_PORT}")
        else:
            print(f"[INIT] 数据库已存在，跳过初始化，监听端口 {BACKEND_PORT}")
    finally:
        db.close()

    app = Litestar(
        route_handlers=[health, api_router],
        on_app_init=[jwt_auth.on_app_init],
        cors_config=cors_config,
        dependencies={"db": Provide(get_db, sync_to_thread=True)},
        openapi_config=OpenAPIConfig(
            title="职业技能学校-设备借用单系统 API",
            version="1.0.0",
            description="实训设备驱动的职业技能学校月底集中处理设备借用单系统。"
                        "前端端口 3106，后端监听端口 8106。",
            contact=Contact(name="教务系统运维", email="ops@vocational.edu"),
        ),
        debug=True,
    )
    return app


app = create_app()
