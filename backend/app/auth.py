from sqlalchemy.orm import Session
from .models import User
from .exceptions import AuthenticationFailedException
from .schemas import LoginResponse


DEMO_USERS = [
    {"id": "u1", "username": "advisor", "password": "advisor123", "role": "advisor", "name": "张服务顾问"},
    {"id": "u2", "username": "technician", "password": "tech123", "role": "technician", "name": "李维修技师"},
    {"id": "u3", "username": "manager", "password": "manager123", "role": "manager", "name": "王售后经理"},
]


def init_demo_users(db: Session):
    for user_data in DEMO_USERS:
        existing = db.query(User).filter(User.username == user_data["username"]).first()
        if not existing:
            user = User(**user_data)
            db.add(user)
    db.commit()


def authenticate_user(db: Session, username: str, password: str) -> LoginResponse:
    user = db.query(User).filter(User.username == username).first()
    if not user or user.password != password:
        raise AuthenticationFailedException()
    
    return LoginResponse(
        token=f"token_{user.id}_{username}",
        userId=user.id,
        username=user.username,
        name=user.name,
        role=user.role
    )


def check_permission(user_role: str, target_status: str) -> bool:
    permission_matrix = {
        "pending_review": ["technician", "manager"],
        "review_passed": ["manager"],
        "synced": ["manager"],
    }
    return user_role in permission_matrix.get(target_status, [])
