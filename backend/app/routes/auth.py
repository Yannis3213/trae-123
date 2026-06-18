from litestar import Request, Router, get, post
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.schemas import UserLogin, TokenResponse, UserResponse
from app.auth import verify_password, create_access_token, get_current_user_from_token
from datetime import timedelta


def get_user_from_request(request: Request, db: Session) -> User:
    token = None
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = request.query_params.get("token")
    
    if not token:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return get_current_user_from_token(token, db)


class AuthController(Controller):
    path = "/api/auth"
    dependencies = {"db": Provide(get_db)}

    @post("/login")
    async def login(self, data: UserLogin, db: Session) -> TokenResponse:
        user = db.query(User).filter(User.username == data.username).first()
        if not user or not verify_password(data.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid username or password")

        access_token = create_access_token(
            data={"sub": user.username, "role": user.role},
            expires_delta=timedelta(minutes=480)
        )

        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            user=UserResponse.model_validate(user)
        )

    @get("/me")
    async def get_me(self, request: Request, db: Session) -> UserResponse:
        user = get_user_from_request(request, db)
        return UserResponse.model_validate(user)


auth_router = Router(path="/auth", route_handlers=[AuthController])
