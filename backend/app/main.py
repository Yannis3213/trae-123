from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse
from starlette.routing import Route
from app.core.config import CORS_ORIGINS, BACKEND_PORT
from app.api.auth import routes as auth_routes
from app.api.records import routes as record_routes


async def homepage(request):
    return JSONResponse({
        "name": "三甲医院医务部病历整改单系统 API",
        "version": "1.0.0",
        "status": "running",
        "port": BACKEND_PORT,
    })


routes = [
    Route("/", homepage),
    *auth_routes,
    *record_routes,
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
]

app = Starlette(
    debug=True,
    routes=routes,
    middleware=middleware,
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=BACKEND_PORT,
        reload=True,
    )
