from litestar import Litestar, Router, get, post, Request
from litestar.controller import Controller
from litestar.di import Provide
from litestar.params import Parameter
from litestar.middleware.base import AbstractMiddleware
from litestar.response import Response
from litestar.status_codes import HTTP_400_BAD_REQUEST, HTTP_403_FORBIDDEN, HTTP_404_NOT_FOUND
from litestar.config.cors import CORSConfig
from litestar.types import Scope, Receive, Send
from sqlalchemy.orm import Session

from database import init_db
from schemas import (
    UserSchema, LoginSchema, DeviationOrderSchema, DeviationOrderCreate,
    DeviationOrderUpdate, DeviationOrderListSchema, PaginatedResponse,
    ProcessSchema, BatchProcessSchema, BatchProcessResponse, AssignSchema,
    StatisticsSchema, ExceptionReasonSchema, ProcessingRecordSchema,
    AuditNoteSchema, OperationResultSchema, ExceptionCleanupSummary,
)
from services import (
    get_db, get_user_by_username, list_users, create_deviation_order,
    list_deviation_orders, get_deviation_order, process_order,
    batch_process_orders, get_statistics, list_exception_reasons,
    get_audit_notes, get_processing_records, get_batch_result,
    assign_order, correct_order,
)


def to_schema(obj, schema_cls):
    if obj is None:
        return None
    return schema_cls.model_validate(obj)


def to_schema_list(objs, schema_cls):
    return [schema_cls.model_validate(obj) for obj in objs]

FRONTEND_PORT = 3102
BACKEND_PORT = 8102

cors_config = CORSConfig(
    allow_origins=[
        f"http://localhost:{FRONTEND_PORT}",
        f"http://127.0.0.1:{FRONTEND_PORT}",
    ],
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["Content-Type", "Authorization", "X-User-Role", "X-User-Name"],
    allow_credentials=True,
)


class AuthMiddleware(AbstractMiddleware):
    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        username = ""
        role = ""

        for key, value in headers.items():
            if key.lower() == b"x-user-name":
                username = value.decode("utf-8")
            if key.lower() == b"x-user-role":
                role = value.decode("utf-8")

        scope["current_username"] = username
        scope["current_role"] = role

        await self.app(scope, receive, send)


class AuthController(Controller):
    path = "/api/auth"
    dependencies = {"db": Provide(get_db)}

    @post("/login")
    async def login(self, db: Session, data: LoginSchema) -> UserSchema:
        user = get_user_by_username(db, data.username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        return UserSchema.model_validate(user)

    @get("/users")
    async def get_users(self, db: Session) -> list[UserSchema]:
        users = list_users(db)
        return [UserSchema.model_validate(u) for u in users]


class DeviationOrderController(Controller):
    path = "/api/deviation-orders"
    dependencies = {"db": Provide(get_db)}

    @get("/statistics")
    async def get_stats(self, request: Request, db: Session) -> StatisticsSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        return get_statistics(db, user)

    @get("/")
    async def list_orders(
        self,
        request: Request,
        db: Session,
        status: str | None = Parameter(default=None),
        warning_level: str | None = Parameter(default=None),
        keyword: str | None = Parameter(default=None),
        skip: int = Parameter(default=0),
        limit: int = Parameter(default=20),
    ) -> PaginatedResponse:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        total, items = list_deviation_orders(db, user, status, warning_level, keyword, skip, limit)
        return PaginatedResponse(
            total=total,
            items=to_schema_list(items, DeviationOrderListSchema),
        )

    @post("/")
    async def create_order(self, request: Request, db: Session, data: DeviationOrderCreate) -> DeviationOrderSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            order = create_deviation_order(db, data, user)
            return to_schema(order, DeviationOrderSchema)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @get("/{order_id:int}")
    async def get_order(self, request: Request, db: Session, order_id: int) -> DeviationOrderSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            order = get_deviation_order(db, order_id, user)
            return to_schema(order, DeviationOrderSchema)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @post("/{order_id:int}/assign")
    async def assign(self, request: Request, db: Session, order_id: int, data: AssignSchema) -> DeviationOrderSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            order = assign_order(db, order_id, data, user)
            return to_schema(order, DeviationOrderSchema)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @post("/{order_id:int}/process")
    async def process(self, request: Request, db: Session, order_id: int, data: ProcessSchema) -> OperationResultSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            result = process_order(db, order_id, data, user)
            return OperationResultSchema(
                order=to_schema(result["order"], DeviationOrderSchema),
                operation=result["operation"],
                handler=result["handler"],
                handler_role=result["handler_role"],
                version=result["version"],
                exception_cleanup=result.get("exception_cleanup"),
            )
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @post("/{order_id:int}/correct")
    async def correct(self, request: Request, db: Session, order_id: int, data: DeviationOrderUpdate) -> OperationResultSchema:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            result = correct_order(db, order_id, data, user)
            return OperationResultSchema(
                order=to_schema(result["order"], DeviationOrderSchema),
                operation=result["operation"],
                handler=result["handler"],
                handler_role=result["handler_role"],
                version=result["version"],
                exception_cleanup=result.get("exception_cleanup"),
            )
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @post("/batch")
    async def batch_process(self, request: Request, db: Session, data: BatchProcessSchema) -> BatchProcessResponse:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            result = batch_process_orders(db, data, user)
            return BatchProcessResponse(**result)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @get("/batch/{batch_id:str}")
    async def get_batch(self, request: Request, db: Session, batch_id: str) -> BatchProcessResponse:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            result = get_batch_result(db, batch_id, user)
            return BatchProcessResponse(**result)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @get("/{order_id:int}/records")
    async def get_records(self, request: Request, db: Session, order_id: int) -> list[ProcessingRecordSchema]:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            records = get_processing_records(db, order_id, user)
            return to_schema_list(records, ProcessingRecordSchema)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)

    @get("/{order_id:int}/audit-notes")
    async def get_audit(self, request: Request, db: Session, order_id: int) -> list[AuditNoteSchema]:
        username = request.headers.get("X-User-Name", "")
        if not username:
            return Response(content={"detail": "未登录"}, status_code=HTTP_403_FORBIDDEN)
        user = get_user_by_username(db, username)
        if not user:
            return Response(content={"detail": "用户不存在"}, status_code=HTTP_404_NOT_FOUND)
        try:
            notes = get_audit_notes(db, order_id, user)
            return to_schema_list(notes, AuditNoteSchema)
        except PermissionError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_403_FORBIDDEN)
        except ValueError as e:
            return Response(content={"detail": str(e)}, status_code=HTTP_400_BAD_REQUEST)


class ExceptionController(Controller):
    path = "/api/exception-reasons"
    dependencies = {"db": Provide(get_db)}

    @get("/")
    async def list_exceptions(self, db: Session) -> list[ExceptionReasonSchema]:
        exceptions = list_exception_reasons(db)
        return to_schema_list(exceptions, ExceptionReasonSchema)


@get("/api/health")
async def health_check() -> dict:
    return {"status": "ok", "message": "偏差处理单系统运行正常"}


def create_app() -> Litestar:
    init_db()

    api_router = Router(
        path="",
        route_handlers=[
            AuthController,
            DeviationOrderController,
            ExceptionController,
            health_check,
        ],
    )

    app = Litestar(
        route_handlers=[api_router],
        cors_config=cors_config,
        middleware=[AuthMiddleware],
    )
    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=BACKEND_PORT)
