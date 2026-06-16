from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from . import database
from .routers import auth_router, events_router, registrations_router, checkins_router
from .routers import activity_forms_router, batch_router, audit_router


FRONTEND_ORIGIN = "http://localhost:3009"


@asynccontextmanager
async def lifespan(app: FastAPI):
    database.init_db()
    yield


app = FastAPI(
    title="图书馆-批量导入后校验读者活动单系统",
    description="追踪读者活动单办理时限的校验系统",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "message": "图书馆读者活动单系统运行正常"}


app.include_router(auth_router, prefix="/api/auth", tags=["认证"])
app.include_router(events_router, prefix="/api/events", tags=["活动管理"])
app.include_router(registrations_router, prefix="/api/registrations", tags=["活动报名"])
app.include_router(checkins_router, prefix="/api/checkins", tags=["签到核销"])
app.include_router(activity_forms_router, prefix="/api/activity-forms", tags=["读者活动单"])
app.include_router(batch_router, prefix="/api/batch", tags=["批量处理"])
app.include_router(audit_router, prefix="/api/audit", tags=["审计轨迹"])
