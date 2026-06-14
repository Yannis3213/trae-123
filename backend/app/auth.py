from datetime import datetime, timedelta
from typing import Optional, Tuple
from jose import JWTError, jwt
from passlib.context import CryptContext
from litestar import Request
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import User, Role, OrderStatus, ColdChainOutboundOrder
from .schemas import UserResponse

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def get_user_from_token(token: str, db: Session) -> Optional[User]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            return None
    except JWTError:
        return None
    user = db.query(User).filter(User.username == username).first()
    return user


async def get_current_user(request: Request) -> User:
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise NotAuthorizedException("未提供有效的认证令牌")

    token = auth_header.replace("Bearer ", "")
    db = next(get_db())
    user = get_user_from_token(token, db)
    if user is None:
        raise NotAuthorizedException("认证令牌无效或已过期")
    return user


async def require_roles(allowed_roles: Tuple[Role, ...], user: User) -> User:
    if user.role not in allowed_roles:
        raise PermissionDeniedException(f"需要以下角色之一: {[r.value for r in allowed_roles]}")
    return user


def validate_state_transition(
    order: ColdChainOutboundOrder,
    target_status: Optional[OrderStatus],
    user_role: Role
) -> Tuple[bool, str]:
    if target_status is None:
        return True, ""

    current_status = order.status

    if user_role == Role.WAREHOUSE_KEEPER:
        if current_status == OrderStatus.PENDING_ASSIGNMENT and target_status == OrderStatus.PROCESSING:
            return True, ""
        if current_status == OrderStatus.PROCESSING and target_status == OrderStatus.PENDING_ASSIGNMENT:
            return True, "退回补正操作"
        return False, "仓管员只能创建、派发或退回补正单据"

    if user_role == Role.TEMP_CONTROL_SUPERVISOR:
        if current_status == OrderStatus.PROCESSING and target_status == OrderStatus.PROCESSING:
            return True, "继续处理"
        if current_status == OrderStatus.PROCESSING and target_status == OrderStatus.PENDING_ASSIGNMENT:
            return True, "退回补正"
        return False, "温控主管只能处理进行中的单据"

    if user_role == Role.WAREHOUSE_MANAGER:
        if current_status == OrderStatus.PROCESSING and target_status == OrderStatus.CLOSED:
            return True, ""
        if current_status == OrderStatus.PROCESSING and target_status == OrderStatus.PENDING_ASSIGNMENT:
            return True, "退回补正"
        return False, "仓储经理只能复核并关闭单据或退回补正"

    return False, "状态流转不合法"


def validate_version(order: ColdChainOutboundOrder, provided_version: int) -> Tuple[bool, str]:
    if order.version != provided_version:
        return False, f"版本冲突: 当前版本={order.version}, 提交版本={provided_version}"
    return True, ""


def validate_handler(order: ColdChainOutboundOrder, user: User) -> Tuple[bool, str]:
    if order.status == OrderStatus.PROCESSING:
        if order.current_handler and order.current_handler != user.full_name:
            return False, f"当前处理人应为 {order.current_handler}, 而不是 {user.full_name}"
    return True, ""


def check_required_attachments(
    order: ColdChainOutboundOrder,
    target_status: OrderStatus,
    user_role: Role
) -> Tuple[bool, str, list]:
    from .models import ProcessingNode

    missing = []
    node = order.current_node

    required_map = {
        (ProcessingNode.OUTBOUND_REVIEW, OrderStatus.PROCESSING, Role.WAREHOUSE_KEEPER): [
            "出库单", "温控记录", "质检报告"
        ],
        (ProcessingNode.LOADING_HANDOVER, OrderStatus.PROCESSING, Role.TEMP_CONTROL_SUPERVISOR): [
            "装车单", "温度监控记录", "交接单"
        ],
        (ProcessingNode.RECEIPT_WRITEBACK, OrderStatus.CLOSED, Role.WAREHOUSE_MANAGER): [
            "签收单", "回单确认", "全程温控报告"
        ],
    }

    key = (node, target_status, user_role)
    if key not in required_map:
        return True, "", []

    required_files = required_map[key]
    existing_files = {att.file_name for att in order.attachments if att.node == node and att.is_required}

    for required in required_files:
        if not any(required in existing for existing in existing_files):
            missing.append(required)

    if missing:
        return False, f"缺少必填附件: {', '.join(missing)}", missing

    return True, "", []
