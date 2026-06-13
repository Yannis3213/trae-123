import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'data', 'medical_records.db')}")

BACKEND_PORT = int(os.getenv("BACKEND_PORT", 8108))
FRONTEND_PORT = int(os.getenv("FRONTEND_PORT", 3108))

CORS_ORIGINS = [
    f"http://localhost:{FRONTEND_PORT}",
    f"http://127.0.0.1:{FRONTEND_PORT}",
]

ROLES = {
    "DEPT_SECRETARY": "科室秘书",
    "QC_DOCTOR": "质控医生",
    "MEDICAL_DIRECTOR": "医务部主任",
}

RECORD_STATUS = {
    "DRAFT": "草稿",
    "PENDING_QC": "待质控",
    "QC_PASSED": "质控通过",
    "QC_REJECTED": "质控退回",
    "PENDING_RECTIFICATION": "待整改",
    "RECTIFICATION_SUBMITTED": "整改待复核",
    "RECTIFICATION_REJECTED": "整改退回",
    "FILED": "已归档",
}

WARN_LEVELS = {
    "NORMAL": "正常",
    "WARNING": "临期",
    "OVERDUE": "逾期",
}
