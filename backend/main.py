import uvicorn
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

from config import settings
from database import init_db
from routes import routes


def create_app() -> Starlette:
    middleware = [
        Middleware(
            CORSMiddleware,
            allow_origins=[settings.FRONTEND_ORIGIN, "http://localhost:3008"],
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
            expose_headers=["*"],
        ),
    ]

    app = Starlette(
        debug=True,
        middleware=middleware,
        routes=[route for route in routes.routes],
    )

    @app.on_event("startup")
    async def startup():
        await init_db()
        print(
            f"📰 新闻采编中心-稿件审核单系统 后端服务启动中...\n"
            f"   数据库: SQLite ({settings.DATABASE_URL})\n"
            f"   监听端口: {settings.BACKEND_PORT}\n"
            f"   前端来源: {settings.FRONTEND_ORIGIN}\n"
        )

    @app.exception_handler(Exception)
    async def global_exception(request, exc):
        import traceback
        traceback.print_exc()
        return JSONResponse(
            {
                "code": 500,
                "message": f"服务器内部错误: {str(exc)}",
                "current_role": None,
            },
            status_code=500,
        )

    return app


app = create_app()


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.BACKEND_PORT,
        reload=True,
        reload_dirs=["."],
    )
