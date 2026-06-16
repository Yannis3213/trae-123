import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DB_PATH = os.environ.get("DB_PATH", str(BASE_DIR / "data" / "dispatch.db"))
SECRET_KEY = os.environ.get("SECRET_KEY", "vocational-school-dispatch-secret-key-2024")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

BACKEND_PORT = 8008
FRONTEND_PORT = 3008

CORS_ORIGINS = [
    f"http://localhost:{FRONTEND_PORT}",
    f"http://127.0.0.1:{FRONTEND_PORT}",
]

ROLE_REGISTRAR = "registrar"
ROLE_AUDIT_SUPERVISOR = "audit_supervisor"
ROLE_SCHOOL_REVIEWER = "school_reviewer"

QUEUE_ADMISSION_CONSULTANT = "admission_consultant"
QUEUE_ACADEMIC_DIRECTOR = "academic_director"
QUEUE_SCHOOL_ADMIN = "school_admin"

ROLE_TO_QUEUE = {
    ROLE_REGISTRAR: QUEUE_ADMISSION_CONSULTANT,
    ROLE_AUDIT_SUPERVISOR: QUEUE_ACADEMIC_DIRECTOR,
    ROLE_SCHOOL_REVIEWER: QUEUE_SCHOOL_ADMIN,
}

STATUS_PENDING_SIGN = "pending_sign"
STATUS_ABNORMAL_RETURN = "abnormal_return"
STATUS_SIGN_COMPLETED = "sign_completed"

MAIN_STATUS_ENTERPRISE_INTERNSHIP = "enterprise_internship"
MAIN_STATUS_POSITION_MATCH = "position_match"
MAIN_STATUS_RETURN_VISIT = "return_visit"
MAIN_STATUS_COMPLETED = "completed"

ACTION_CORRECT = "correct"
ACTION_PROCESS = "process"
ACTION_ARCHIVE = "archive"
