from fastapi import FastAPI, Depends, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from typing import List, Optional
import json

from .database import engine, Base, get_db
from .models import *
from .schemas import *
from .auth import authenticate_user, init_demo_users
from .seed import init_seed_data
from . import crud

Base.metadata.create_all(bind=engine)

app = FastAPI(title="汽车4S店-月底集中处理试驾申请系统")

origins = [
    "http://localhost:3006",
    "http://127.0.0.1:3006",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="static"), name="static")


@app.on_event("startup")
def startup_event():
    db = next(get_db())
    init_demo_users(db)
    init_seed_data(db)


def get_current_user(x_user_role: Optional[str] = Header(None), x_user_name: Optional[str] = Header(None), x_user_id: Optional[str] = Header(None)):
    return {
        "role": x_user_role or "advisor",
        "name": x_user_name or "系统用户",
        "id": x_user_id or "u1",
    }


@app.post("/api/auth/login", response_model=LoginResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_user(db, request.username, request.password)


@app.get("/api/applications")
def list_applications(
    queue: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.get_applications(db, queue=queue, status=status)


@app.get("/api/applications/{app_id}")
def get_application(
    app_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.get_application(db, app_id)


@app.post("/api/applications")
def create_application(
    data: TestDriveApplicationCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.create_application(db, data, current_user["id"], current_user["name"])


@app.put("/api/applications/{app_id}/status")
def update_status(
    app_id: str,
    data: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.update_application_status(db, app_id, data, current_user["role"], current_user["name"])


@app.post("/api/applications/batch-process", response_model=BatchResult)
def batch_process(
    data: BatchProcessRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.batch_process(db, data, current_user["role"], current_user["name"])


@app.put("/api/applications/{app_id}/rectify")
def rectify_application(
    app_id: str,
    data: TestDriveApplicationRectify,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.rectify_application(db, app_id, data, current_user["role"], current_user["name"])


@app.get("/api/applications/{app_id}/records")
def get_records(
    app_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.get_process_records(db, app_id)


@app.post("/api/applications/{app_id}/notes")
def add_note(
    app_id: str,
    data: AuditNoteCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.add_audit_note(db, app_id, data)


@app.get("/api/queue/stats", response_model=QueueStats)
def get_queue_stats(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.get_queue_stats(db)


@app.get("/api/monthly-board", response_model=List[MonthlyBoardItem])
def get_monthly_board(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return crud.get_monthly_board(db)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "message": "汽车4S店-月底集中处理试驾申请系统后端服务运行正常"}
