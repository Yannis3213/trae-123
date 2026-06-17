import io
import csv
import json
from datetime import datetime
from typing import Optional, List
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import database
import models
import schemas
import auth
import crud
from models import Role
from auth import get_current_user, require_roles, build_user_out, authenticate_user, create_access_token
from crud import (
    list_orders, get_order, create_order, submit_for_audit,
    auditor_process, reviewer_process, update_order_basic,
    batch_import_orders, list_batches, get_batch, retry_batch_items
)

FRONTEND_PORT = 3006
BACKEND_PORT = 8006

app = FastAPI(title="服装加工厂-批量导入后校验尾货处理单系统")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        f"http://localhost:{FRONTEND_PORT}",
        f"http://127.0.0.1:{FRONTEND_PORT}",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    database.Base.metadata.create_all(bind=database.engine)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "time": datetime.utcnow().isoformat(),
        "frontend_port": FRONTEND_PORT,
        "backend_port": BACKEND_PORT
    }


@app.post("/api/auth/login")
def login(req: schemas.LoginRequest, db: Session = Depends(database.get_db)):
    user = authenticate_user(db, req.username, req.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="用户名或密码错误")
    token = create_access_token(data={"sub": str(user.id)})
    return schemas.TokenResponse(
        access_token=token,
        token_type="bearer",
        user=build_user_out(user)
    )


@app.get("/api/auth/me")
def me(current_user: models.User = Depends(get_current_user)):
    return build_user_out(current_user)


@app.get("/api/orders", response_model=schemas.OrderListResponse)
def list_orders_endpoint(
    page: int = 1,
    page_size: int = 20,
    status: Optional[str] = None,
    keyword: Optional[str] = None,
    business_line: Optional[str] = None,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user)
):
    items, total, stats = list_orders(db, page, page_size, status, keyword, business_line)
    return schemas.OrderListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        stats=stats
    )


@app.get("/api/orders/{order_id}", response_model=schemas.TailGoodsOrderOut)
def get_order_endpoint(
    order_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user)
):
    order = get_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="尾货处理单不存在")
    return order


@app.post("/api/orders", response_model=schemas.TailGoodsOrderOut)
def create_order_endpoint(
    data: schemas.TailGoodsOrderCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REGISTRAR))
):
    try:
        return create_order(db, data, current_user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/api/orders/{order_id}", response_model=schemas.TailGoodsOrderOut)
def update_order_endpoint(
    order_id: int,
    data: schemas.TailGoodsOrderUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REGISTRAR))
):
    try:
        return update_order_basic(db, order_id, data, current_user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/orders/{order_id}/submit-audit", response_model=schemas.TailGoodsOrderOut)
def submit_audit_endpoint(
    order_id: int,
    req: schemas.OrderActionRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REGISTRAR))
):
    try:
        return submit_for_audit(db, order_id, current_user, req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/orders/{order_id}/audit/{action}", response_model=schemas.TailGoodsOrderOut)
def audit_endpoint(
    order_id: int,
    action: str,
    req: schemas.OrderActionRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.AUDITOR))
):
    try:
        return auditor_process(db, order_id, current_user, action, req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/orders/{order_id}/review/{action}", response_model=schemas.TailGoodsOrderOut)
def review_endpoint(
    order_id: int,
    action: str,
    req: schemas.OrderActionRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REVIEWER))
):
    try:
        return reviewer_process(db, order_id, current_user, action, req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/batches", response_model=schemas.BatchListResponse)
def list_batches_endpoint(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user)
):
    items, total = list_batches(db)
    return schemas.BatchListResponse(items=items, total=total)


@app.get("/api/batches/{batch_id}", response_model=schemas.BatchImportOut)
def get_batch_endpoint(
    batch_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user)
):
    batch = get_batch(db, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="批次不存在")
    return batch


def parse_csv_content(content: str) -> List[dict]:
    rows = []
    reader = csv.DictReader(io.StringIO(content))
    for row in reader:
        r = {}
        for k, v in row.items():
            r[k.strip()] = v.strip() if isinstance(v, str) else v
        rows.append(r)
    return rows


@app.post("/api/batches/import", response_model=schemas.BatchImportOut)
async def batch_import_endpoint(
    file: UploadFile = File(...),
    mode: str = Form("smart"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REGISTRAR))
):
    filename = file.filename or "unknown.csv"
    try:
        raw_bytes = await file.read()
        content = None
        for encoding in ["utf-8", "gbk", "utf-8-sig"]:
            try:
                content = raw_bytes.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        if content is None:
            raise HTTPException(status_code=400, detail="文件编码无法识别")
        try:
            stripped = content.strip()
            if stripped.startswith("["):
                rows = json.loads(stripped)
            else:
                rows = parse_csv_content(content)
        except json.JSONDecodeError:
            rows = parse_csv_content(content)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件解析失败: {e}")

    if not isinstance(rows, list):
        raise HTTPException(status_code=400, detail="文件内容格式不正确")

    try:
        return batch_import_orders(db, rows, current_user, filename, mode)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/batches/{batch_id}/retry", response_model=schemas.BatchImportOut)
def retry_batch_endpoint(
    batch_id: int,
    req: schemas.BatchRetryRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(require_roles(Role.REGISTRAR))
):
    try:
        return retry_batch_items(db, batch_id, req.item_ids, req.mode, current_user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/status-definitions")
def status_definitions(
    current_user: models.User = Depends(get_current_user)
):
    return {
        "roles": {
            Role.REGISTRAR: "尾货处理登记员",
            Role.AUDITOR: "尾货处理审核主管",
            Role.REVIEWER: "服装加工厂复核负责人",
        },
        "order_statuses": {
            "待登记": {"color": "gray", "desc": "登记员创建草稿"},
            "待核验": {"color": "blue", "desc": "审核主管处理"},
            "缺材料": {"color": "orange", "desc": "登记员补正材料"},
            "逾期": {"color": "red", "desc": "登记员处理逾期"},
            "退回": {"color": "purple", "desc": "登记员补正后重提"},
            "核验通过": {"color": "cyan", "desc": "审核主管已通过"},
            "待复核": {"color": "indigo", "desc": "复核负责人处理"},
            "复核通过": {"color": "teal", "desc": "可归档"},
            "已归档": {"color": "green", "desc": "流程结束"},
            "并发冲突": {"color": "rose", "desc": "登记员刷新重提"},
        },
        "business_lines": [
            {"key": "register", "name": "尾货处理单登记",
             "desc": "登记员：创建、补正、发起核验"},
            {"key": "audit", "name": "过程核验",
             "desc": "审核主管：核验、标记异常、通过或退回"},
            {"key": "review", "name": "复核归档",
             "desc": "复核负责人：复核通过、归档、退回"},
        ]
    }
