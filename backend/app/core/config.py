from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "app" / "data"
DATA_DIR.mkdir(exist_ok=True)
DB_PATH = DATA_DIR / "verification.db"
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

APP_HOST = "0.0.0.0"
APP_PORT = 8002

CORS_ORIGINS = [
    "http://localhost:3002",
    "http://127.0.0.1:3002",
]

ROLE_REGISTRAR = "registrar"
ROLE_SUPERVISOR = "supervisor"
ROLE_MANAGER = "manager"
ROLES = [ROLE_REGISTRAR, ROLE_SUPERVISOR, ROLE_MANAGER]

ROLE_LABELS = {
    ROLE_REGISTRAR: "交易核查登记员",
    ROLE_SUPERVISOR: "交易核查审核主管",
    ROLE_MANAGER: "证券营业部复核负责人",
}

STATUS_PENDING = "待派发"
STATUS_PROCESSING = "处理中"
STATUS_CLOSED = "已关闭"
STATUSES = [STATUS_PENDING, STATUS_PROCESSING, STATUS_CLOSED]

WARNING_NORMAL = "normal"
WARNING_APPROACHING = "approaching"
WARNING_OVERDUE = "overdue"

APPROACHING_DAYS = 2
DEADLINE_DAYS = 5

EXCEPTION_TYPES = [
    "大额异常交易",
    "频繁买卖异常",
    "关联账户异常",
    "可疑资金流向",
    "合规风控异常",
]
