from typing import Annotated, Optional, List, Dict, Any
from litestar import Router, post, get
from litestar.connection import Request
from litestar.datastructures import State, UploadFile
from litestar.params import Body
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.database import get_db
from app.models import ImportBatch, UpgradeComplaint, OfflineLedger, User
from app.schemas import (
    ImportBatchCreate,
    ImportBatchResponse,
    ImportBatchDetailResponse,
    UpgradeComplaintCreate,
    OfflineLedgerResponse,
)
from app.routers.auth import get_current_user
from datetime import datetime
import json
import re


COLUMN_MAP = {
    "客户姓名": "customerName", "姓名": "customerName",
    "客户电话": "customerPhone", "手机号": "customerPhone", "联系电话": "customerPhone",
    "投诉内容": "complaintContent", "投诉描述": "complaintContent",
    "投诉类型": "complaintType", "类型": "complaintType",
    "投诉级别": "complaintLevel", "级别": "complaintLevel",
    "涉及金额": "involvedAmount", "金额": "involvedAmount",
    "涉事产品": "involvedProduct", "产品": "involvedProduct",
    "来源": "source", "渠道": "channel",
    "原部门": "originalDept", "原处理人": "originalHandler",
    "身份证号": "idCard", "地址": "address",
    "投诉单号": "complaintNo",
}


def generate_batch_no() -> str:
    now = datetime.now()
    return f"BATCH{now.strftime('%Y%m%d%H%M%S%f')}"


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


def map_chinese_columns(record: dict) -> dict:
    mapped = {}
    for k, v in record.items():
        key = str(k).strip() if k else k
        if key in COLUMN_MAP:
            mapped[COLUMN_MAP[key]] = v
        else:
            mapped[key] = v
    return mapped


def parse_record(record: dict) -> dict:
    mapped = map_chinese_columns(record)
    return {
        "customer_name": str(mapped.get("customerName", mapped.get("customer_name", ""))).strip(),
        "customer_phone": str(mapped.get("customerPhone", mapped.get("customer_phone", ""))).strip(),
        "complaint_content": str(mapped.get("complaintContent", mapped.get("complaint_content", ""))).strip(),
        "complaint_type": str(mapped.get("complaintType", mapped.get("complaint_type", ""))).strip(),
        "complaint_level": str(mapped.get("complaintLevel", mapped.get("complaint_level", "普通"))).strip(),
        "involved_amount": float(mapped.get("involvedAmount", mapped.get("involved_amount", 0) or 0)),
        "involved_product": str(mapped.get("involvedProduct", mapped.get("involved_product", ""))).strip(),
        "source": str(mapped.get("source", "线下导入")).strip(),
        "channel": str(mapped.get("channel", mapped.get("channel", ""))).strip(),
        "original_dept": str(mapped.get("originalDept", mapped.get("original_dept", ""))).strip(),
        "original_handler": str(mapped.get("originalHandler", mapped.get("original_handler", ""))).strip(),
        "id_card": str(mapped.get("idCard", mapped.get("id_card", ""))).strip(),
        "address": str(mapped.get("address", mapped.get("address", ""))).strip(),
        "complaint_no": str(mapped.get("complaintNo", mapped.get("complaint_no", ""))).strip(),
    }


def decode_csv_content(content: bytes) -> str:
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        pass
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        pass
    try:
        return content.decode("gbk")
    except UnicodeDecodeError:
        pass
    try:
        return content.decode("gb18030")
    except UnicodeDecodeError:
        return content.decode("utf-8", errors="ignore")


def parse_csv_records(content: bytes) -> List[dict]:
    import csv
    import io
    decoded = decode_csv_content(content)
    reader = csv.DictReader(io.StringIO(decoded))
    records = []
    for row in reader:
        records.append({k: v for k, v in row.items()})
    return records


def parse_excel_records(content: bytes) -> List[dict]:
    from openpyxl import load_workbook
    import io
    wb = load_workbook(filename=io.BytesIO(content), data_only=True)
    ws = wb.active
    headers = [cell.value for cell in ws[1]]
    records = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        row_dict = {}
        for h, v in zip(headers, row):
            if h is not None:
                row_dict[h] = v
        if any(v is not None and str(v).strip() for v in row_dict.values()):
            records.append(row_dict)
    return records


def determine_import_status(is_dup: bool, has_diff: bool, data_incomplete: bool) -> str:
    if data_incomplete:
        return "失败"
    if is_dup and has_diff:
        return "重复+差异"
    if is_dup:
        return "重复拦截"
    if has_diff:
        return "差异待核"
    return "成功"


@post("/import")
async def import_batch(
    request: Request,
    state: State,
) -> ImportBatchResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    records = []
    file_name = None
    form_source = "未知来源"
    form_remark = None
    form_records = None

    try:
        form = await request.form()
        if form:
            if form.get("source"): form_source = str(form.get("source"))
            if form.get("remark"): form_remark = str(form.get("remark"))
            if form.get("fileName"): file_name = str(form.get("fileName"))
            if form.get("records"):
                try:
                    form_records = json.loads(str(form.get("records")))
                except Exception:
                    form_records = None
            if "file" in form:
                upload_file = form["file"]
                try:
                    if hasattr(upload_file, "read") and hasattr(upload_file, "filename"):
                        content = await upload_file.read()
                        fname = getattr(upload_file, "filename", None)
                    else:
                        content = bytes(upload_file) if isinstance(upload_file, (bytes, bytearray)) else None
                        fname = None
                    if content:
                        if fname: file_name = fname
                        if fname and fname.endswith(".json"):
                            decoded = decode_csv_content(content)
                            try: records = json.loads(decoded)
                            except Exception: pass
                        elif fname and fname.endswith(".csv"):
                            records = parse_csv_records(content) or []
                        elif fname and (fname.endswith(".xlsx") or fname.endswith(".xls")):
                            records = parse_excel_records(content) or []
                        elif not fname:
                            # 没文件名时尝试自动探测
                            try:
                                records = json.loads(decode_csv_content(content))
                            except Exception:
                                try: records = parse_csv_records(content) or []
                                except Exception: pass
                except Exception:
                    pass
        if form_records:
            records.extend(form_records)
    except Exception:
        pass

    try:
        if not records:
            body = await request.json()
            if isinstance(body, dict):
                if body.get("source"): form_source = str(body.get("source"))
                if body.get("remark"): form_remark = str(body.get("remark"))
                if body.get("fileName") and not file_name: file_name = str(body.get("fileName"))
                if body.get("records"):
                    form_records = body.get("records")
                    if isinstance(form_records, list):
                        records.extend(form_records)
    except Exception:
        pass

    if not records:
        raise HTTPException(status_code=400, detail="未提供任何导入记录")

    batch_no = generate_batch_no()
    batch = ImportBatch(
        batch_no=batch_no,
        source=form_source,
        import_count=len(records),
        file_name=file_name,
        imported_by=current_user.id,
        remark=form_remark,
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
            data_incomplete = not record["customer_name"] or not record["customer_phone"]
            if data_incomplete:
                fail_count += 1
                complaint_no = record.get("complaint_no") or f"TS{datetime.now().strftime('%Y%m%d%H%M%S%f')}{idx + 1:04d}"
                ledger = OfflineLedger(
                    complaint_no=complaint_no,
                    batch_no=batch_no,
                    source=record["source"],
                    original_content=json.dumps(record, ensure_ascii=False),
                    is_duplicate=False,
                    has_difference=False,
                    intercept_reason="数据不全：缺少客户姓名或手机号",
                    import_status=determine_import_status(False, False, True),
                    imported_by=current_user.id,
                )
                db.add(ledger)
                continue

            complaint_no = record.get("complaint_no") or f"TS{datetime.now().strftime('%Y%m%d%H%M%S%f')}{idx + 1:04d}"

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

            import_status = determine_import_status(is_dup, has_diff, False)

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
                import_status=import_status,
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


@get("/api/ledgers")
async def list_ledgers(
    request: Request,
    state: State,
    keyword: Optional[str] = None,
    batch_no: Optional[str] = None,
    source: Optional[str] = None,
    is_duplicate: Optional[bool] = None,
    has_difference: Optional[bool] = None,
    import_status: Optional[str] = None,
) -> List[OfflineLedgerResponse]:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    qp = request.query_params
    if qp:
        if keyword is None and qp.get("keyword"): keyword = qp.get("keyword")
        if batch_no is None and qp.get("batchNo"): batch_no = qp.get("batchNo")
        if batch_no is None and qp.get("batch_no"): batch_no = qp.get("batch_no")
        if source is None and qp.get("source"): source = qp.get("source")
        if is_duplicate is None and qp.get("isDuplicate"):
            is_duplicate = str(qp.get("isDuplicate")).lower() not in ("false", "0", "no", "n", "")
        if is_duplicate is None and qp.get("is_duplicate"):
            is_duplicate = str(qp.get("is_duplicate")).lower() not in ("false", "0", "no", "n", "")
        if has_difference is None and qp.get("hasDifference"):
            has_difference = str(qp.get("hasDifference")).lower() not in ("false", "0", "no", "n", "")
        if has_difference is None and qp.get("has_difference"):
            has_difference = str(qp.get("has_difference")).lower() not in ("false", "0", "no", "n", "")
        if import_status is None and qp.get("importStatus"): import_status = qp.get("importStatus")
        if import_status is None and qp.get("import_status"): import_status = qp.get("import_status")

    query = db.query(OfflineLedger)

    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(or_(
            OfflineLedger.complaint_no.like(kw),
            OfflineLedger.original_content.like(kw),
        ))
    if batch_no:
        query = query.filter(OfflineLedger.batch_no == batch_no)
    if source:
        query = query.filter(OfflineLedger.source == source)
    if is_duplicate is not None:
        query = query.filter(OfflineLedger.is_duplicate == is_duplicate)
    if has_difference is not None:
        query = query.filter(OfflineLedger.has_difference == has_difference)
    if import_status:
        query = query.filter(OfflineLedger.import_status == import_status)

    ledgers = query.order_by(OfflineLedger.created_at.desc()).all()

    complaint_nos = []
    for lg in ledgers:
        if lg.complaint_no:
            complaint_nos.append(lg.complaint_no)
        if lg.duplicate_of:
            complaint_nos.append(lg.duplicate_of)

    complaint_status_map = {}
    complaint_id_map = {}
    if complaint_nos:
        complaints = (
            db.query(UpgradeComplaint)
            .filter(UpgradeComplaint.complaint_no.in_(complaint_nos))
            .all()
        )
        for c in complaints:
            complaint_status_map[c.complaint_no] = c.status
            complaint_id_map[c.complaint_no] = c.id

    result = []
    for lg in ledgers:
        resp = OfflineLedgerResponse.model_validate(lg)
        if lg.original_content:
            try:
                resp.original_parsed = json.loads(lg.original_content)
            except (json.JSONDecodeError, TypeError):
                resp.original_parsed = {"rawText": lg.original_content}
        else:
            resp.original_parsed = {}

        target_no = lg.complaint_no if not lg.duplicate_of else lg.duplicate_of
        resp.related_complaint_status = complaint_status_map.get(target_no)
        resp.related_complaint_id = complaint_id_map.get(target_no)

        result.append(resp)
    return result


batches_router = Router(
    path="/api/batches",
    route_handlers=[import_batch, list_batches, get_batch_detail],
    tags=["批次管理"],
)


ledgers_router = Router(
    path="/",
    route_handlers=[list_ledgers],
    tags=["线下台账"],
)
