import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine
from app.models import (
    User, ReleaseApplication, ProcessRecord, Attachment,
    AuditLog, BatchImportBatch, BatchImportItem,
    BatchProcessBatch, BatchProcessItem
)
from app.routers import (
    auth, release_applications, attachments,
    batch_import, batch_process, audit_logs,
    export as export_router, statistics
)

CORS_ORIGINS = [
    "http://localhost:3009",
]

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
BATCH_IMPORT_DIR = os.path.join(UPLOAD_DIR, "batch_import")
os.makedirs(BATCH_IMPORT_DIR, exist_ok=True)


def create_tables():
    Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(
    title="软件发布管理系统",
    description="软件外包项目发布登记与审核管理平台",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.include_router(auth.router, prefix="/api")
app.include_router(release_applications.router, prefix="/api")
app.include_router(attachments.router, prefix="/api")
app.include_router(batch_import.router, prefix="/api")
app.include_router(batch_process.router, prefix="/api")
app.include_router(audit_logs.router, prefix="/api")
app.include_router(export_router.router, prefix="/api")
app.include_router(statistics.router, prefix="/api")


@app.get("/")
def root():
    return {
        "message": "软件发布管理系统 API 服务运行中",
        "status": "ok",
        "port": 8009
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8009,
        reload=True
    )
