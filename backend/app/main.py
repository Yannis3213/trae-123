import sys
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import engine, Base
from .routers import auth as auth_router
from .routers import orders as orders_router
from .routers import users as users_router

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="水务营业厅-月底集中处理抢修工单系统",
    description="水务抢修工单全流程办理系统：报漏报修、抢修派单、用户回访、复核归档",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.get("/api/health", tags=["系统"])
async def health_check():
    return {
        "status": "ok",
        "service": "water-repair-backend",
        "backend_port": settings.BACKEND_PORT,
    }


app.include_router(auth_router.router)
app.include_router(orders_router.router)
app.include_router(users_router.router)
