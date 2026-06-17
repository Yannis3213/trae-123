from typing import Annotated, Optional, List
from litestar import Router, post, get
from litestar.connection import Request
from litestar.datastructures import State, UploadFile
from litestar.params import Body
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ImportBatch, UpgradeComplaint, OfflineLedger, User
from app.schemas import (
    ImportBatchCreate,
    ImportBatchResponse,
    ImportBatchDetailResponse,
    UpgradeComplaintCreate,
)
from app.routers.auth import get_current_user
from datetime import datetime
import json
import re


def generate_batch_no() -> str:
    now = datetime.now()
    return f"BATCH{now.strftime('%Y%m%d%H%M%S')}"


def extract_keywords(text: Optional[str]) -> str:
    if not text:
        return ""
    clean = re.sub(r"[\s\u3000，。,.!！?？]+", "", text)
    return clean[:50]


def check_duplicate(db: Session, record: dict, customer_phone: str, complaint_content: str) -> tuple[bool, Optional[str]]:
    if not customer_phone:
        return False, None
    keywords = extract_keywords(complaint_content)
    existing = (
        db.query(UpgradeComplaint)
        .filter(UpgradeComplaint.customer_phone == customer_phone)
        .all()
    )
    for c in existing:
        existing_kw = extract_keywords(c.complaint_content)
        if keywords and existing_kw:
            if keywords[:20] == existing_kw[:20]:
                return True, c.complaint_no
    return False, None


def detect_differences(existing: UpgradeComplaint, record: dict) -> tuple[bool, dict, str]:
    field_mapping = {
        "customer_name": "客户姓名",
        "customer_phone": "客户电话",
        "complaint_content": "投诉内容",
        "involved_amount": "涉及金额",
        "complaint_type": "投诉类型",
    }
    diff_fields = {}
    for key, label in field_mapping.items():
        old_val = getattr(existing, key, None)
        new_val = record.get(key)
        if key == "involved_amount":
            try:
                old_val = float(old_val or 0)
                new_val = float(new_val or 0)
            except (ValueError, TypeError):
                pass
        if old_val != new_val:
            diff_fields[key] = {"old": old_val, "new": new_val, "label": label}
    has_diff = len(diff_fields) > 0
    detail_parts = []
    for k, v in diff_fields.items():
        detail_parts.append(f"{v['label']}: {v['old']} → {v['new']}")
    detail = "；".join(detail_parts)
    return has_diff, diff_fields, detail


def parse_record(record: dict) -> dict:
    return {
        "customer_name": str(record.get("customerName", record.get("customer_name", ""))).strip(),
        "customer_phone": str(record.get("customerPhone", record.get("customer_phone", ""))).strip(),
        "complaint_content": str(record.get("complaintContent", record.get("complaint_content", ""))).strip(),
        "complaint_type": str(record.get("complaintType", record.get("complaint_type", ""))).strip(),
        "complaint_level": str(record.get("complaintLevel", record.get("complaint_level", "普通"))).strip(),
        "involved_amount": float(record.get("involvedAmount", record.get("involved_amount", 0) or 0)),
        "involved_product": str(record.get("involvedProduct", record.get("involved_product", ""))).strip(),
        "source": str(record.get("source", "线下导入")).strip(),
        "channel": str(record.get("channel", record.get("channel", ""))).strip(),
        "original_dept": str(record.get("originalDept", record.get("original_dept", ""))).strip(),
        "original_handler": str(record.get("originalHandler", record.get("original_handler", ""))).strip(),
        "id_card": str(record.get("idCard", record.get("id_card", ""))).strip(),
        "address": str(record.get("address", record.get("address", ""))).strip(),
        "complaint_no": str(record.get("complaintNo", record.get("complaint_no", ""))).strip(),
    }


@post("/import")
async def import_batch(
    request: Request,
    state: State,
    data: Annotated[ImportBatchCreate, Body(default=None)] | None = None,
) -> ImportBatchResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    records = []
    file_name = None

    try:
        form = await request.form()
        if "file" in form:
            upload_file = form["file"]
            if isinstance(upload_file):
                content = await upload_file.read()
                file_name = upload_file.filename
                decoded = content.decode("utf-8", errors="ignore")
                if file_name.endswith(".json"):
                    records = json.loads(decoded)
                elif file_name.endswith(".csv"):
                    import csv
                    import io
                    reader = csv.DictReader(io.StringIO(decoded))
                    records = list(reader)
                elif file_name.endswith(".xlsx") or file_name.endswith(".xls"):
                    from openpyxl import load_workbook
                    import io
                    wb = load_workbook(filename=io.BytesIO(content))
                    ws = wb.active
                    headers = [cell.value for cell in ws[1]]
                    records = []
                    for row in ws.iter_rows(min_row=2, values_only=True):
                        records.append(dict(zip(headers, row)))
        if data and data.records:
            records.extend(data.records)
    except Exception:
        pass

    if not records:
        if data and data.records:
            records = data.records

    if not records:
        raise HTTPException(status_code=400, detail="未提供任何导入记录")

    batch_no = generate_batch_no()
    batch = ImportBatch(
        batch_no=batch_no,
        source=data.source if data else "未知来源",
        import_count=len(records),
        file_name=file_name or (data.file_name if data else None),
        imported_by=current_user.id,
        remark=data.remark if data else None,
    )
    db.add(batch)
    db.flush()

    success_count = 0
    fail_count = 0
    duplicate_count = 0
    difference_count = 0

    for idx, raw in enumerate(records):
        try:
            record = parse_record(raw)
            if not record["customer_name"] or not record["customer_phone"]:
                fail_count += 1
                continue

            complaint_no = record.get("complaint_no") or f"TS{datetime.now().strftime('%Y%m%d')}{idx + 1:04d}"

            is_dup, dup_of = check_duplicate(db, record, record["customer_phone"], record["complaint_content"])

            has_diff = False
            diff_fields = {}
            diff_detail = ""
            existing = None
            if is_dup and dup_of:
                existing = db.query(UpgradeComplaint).filter(UpgradeComplaint.complaint_no == dup_of).first()
                if existing:
                    has_diff, diff_fields, diff_detail = detect_differences(existing, record)
                    if has_diff:
                        difference_count += 1

            if is_dup:
                duplicate_count += 1

            ledger = OfflineLedger(
                complaint_no=complaint_no,
                batch_no=batch_no,
                source=record["source"],
                original_content=json.dumps(record, ensure_ascii=False),
                is_duplicate=is_dup,
                duplicate_of=dup_of,
                duplicate_check_fields={
                    "customer_phone": record["customer_phone"],
                    "keywords": extract_keywords(record["complaint_content"]),
                },
                has_difference=has_diff,
                difference_fields=diff_fields,
                difference_detail=diff_detail,
                intercept_reason=None,
                import_status="成功",
                imported_by=current_user.id,
            )
            db.add(ledger)

            if not is_dup:
                complaint = UpgradeComplaint(
                    complaint_no=complaint_no,
                    batch_id=batch.id,
                    source=record["source"],
                    channel=record["channel"],
                    customer_name=record["customer_name"],
                    customer_phone=record["customer_phone"],
                    id_card=record["id_card"],
                    address=record["address"],
                    complaint_type=record["complaint_type"],
                    complaint_content=record["complaint_content"],
                    complaint_level=record["complaint_level"],
                    involved_product=record["involved_product"],
                    involved_amount=record["involved_amount"],
                    original_dept=record["original_dept"],
                    original_handler=record["original_handler"],
                    original_status="待处理",
                    status="待提交",
                    is_duplicate=False,
                    has_difference=False,
                )
                db.add(complaint)
            success_count += 1
        except Exception as e:
            fail_count += 1
            db.rollback()
            continue

    batch.success_count = success_count
    batch.fail_count = fail_count
    batch.duplicate_count = duplicate_count
    batch.difference_count = difference_count
    db.commit()
    db.refresh(batch)

    user = db.query(User).filter(User.id == batch.imported_by).first()
    resp = ImportBatchResponse.model_validate(batch)
    resp.imported_by_name = user.real_name if user else None
    return resp


@get("")
async def list_batches(request: Request, state: State) -> List[ImportBatchResponse]:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    batches = db.query(ImportBatch).order_by(ImportBatch.imported_at.desc()).all()
    result = []
    for b in batches:
        resp = ImportBatchResponse.model_validate(b)
        user = db.query(User).filter(User.id == b.imported_by).first()
        resp.imported_by_name = user.real_name if user else None
        result.append(resp)
    return result


@get("/{batch_id:int}")
async def get_batch_detail(
    request: Request,
    state: State,
    batch_id: int,
) -> ImportBatchDetailResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    batch = db.query(ImportBatch).filter(ImportBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="批次不存在")

    user = db.query(User).filter(User.id == batch.imported_by).first()

    ledgers = (
        db.query(OfflineLedger)
        .filter(OfflineLedger.batch_no == batch.batch_no)
        .all()
    )

    dup_items = []
    diff_items = []
    inter_items = []
    for lg in ledgers:
        item = {
            "complaintNo": lg.complaint_no,
            "customerName": "",
            "customerPhone": "",
            "complaintContent": "",
            "involvedAmount": 0,
        }
        try:
            if lg.original_content:
                oc = json.loads(lg.original_content)
                item["customerName"] = oc.get("customer_name", "")
                item["customerPhone"] = oc.get("customer_phone", "")
                item["complaintContent"] = oc.get("complaint_content", "")
                item["involvedAmount"] = oc.get("involved_amount", 0)
        except Exception:
            pass
        if lg.is_duplicate:
            item["duplicateOf"] = lg.duplicate_of
            dup_items.append(item)
        if lg.has_difference:
            diff_item = dict(item)
            diff_item["differenceDetail"] = lg.difference_detail
            diff_item["differenceFields"] = lg.difference_fields
            diff_items.append(diff_item)
        if lg.intercept_reason:
            inter_item = dict(item)
            inter_item["interceptReason"] = lg.intercept_reason
            inter_items.append(inter_item)

    resp = ImportBatchDetailResponse.model_validate(batch)
    resp.imported_by_name = user.real_name if user else None
    resp.duplicate_items = dup_items
    resp.difference_items = diff_items
    resp.intercepted_items = inter_items
    return resp


batches_router = Router(
    path="/api/batches",
    route_handlers=[import_batch, list_batches, get_batch_detail],
    tags=["批次管理"],
)
