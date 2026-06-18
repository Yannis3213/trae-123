from litestar import Router, post, get
from litestar.controller import Controller
from litestar.exceptions import HTTPException
from database import SessionLocal, User
from schemas import LoginRequest, LoginResponse, UserInfo
from auth import verify_password, create_access_token, get_current_user
from litestar import Request


class AuthController(Controller):
    path = "/"

    @post("/login")
    async def login(self, data: LoginRequest) -> dict:
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.username == data.username).first()
            if not user or not verify_password(data.password, user.password_hash):
                raise HTTPException(status_code=401, detail="用户名或密码错误")

            access_token = create_access_token(
                data={"sub": str(user.id), "role": user.role.value, "username": user.username}
            )
            return {
                "success": True,
                "data": {
                    "token": access_token,
                    "user": {
                        "id": user.id,
                        "username": user.username,
                        "real_name": user.real_name,
                        "role": user.role.value
                    }
                }
            }
        finally:
            db.close()

    @get("/me")
    async def get_me(self, request: Request) -> dict:
        user = get_current_user(request)
        return {
            "success": True,
            "data": {
                "id": user.id,
                "username": user.username,
                "real_name": user.real_name,
                "role": user.role.value
            }
        }


auth_router = Router(path="/api/auth", route_handlers=[AuthController])
