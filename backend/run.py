import os
import sys
import socket

_orig_getaddrinfo = socket.getaddrinfo
def _patched_getaddrinfo(host, port, *args, **kwargs):
    try:
        return _orig_getaddrinfo(host, port, *args, **kwargs)
    except socket.gaierror:
        return _orig_getaddrinfo("127.0.0.1", port, *args, **kwargs)
socket.getaddrinfo = _patched_getaddrinfo

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import init_db
from seed import seed

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from routers.visa import router as visa_router
from routers.batch import router as batch_router
from routers.stats import router as stats_router
from routers.users import router as users_router

app = FastAPI(title="旅行社-月底集中处理签证申请系统", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:31010"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(visa_router)
app.include_router(batch_router)
app.include_router(stats_router)
app.include_router(users_router)


@app.on_event("startup")
def startup():
    db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "visa_system.db")
    if not os.path.exists(db_path):
        print("首次启动，初始化数据库并填充演示数据...")
        seed()
    else:
        init_db()
    print("数据库就绪")


@app.get("/api/health")
def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8101)
