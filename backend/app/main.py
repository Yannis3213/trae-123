from litestar import Litestar, Router, get, post, put, delete
from litestar.controller import Controller
from litestar.di import Provide
from litestar.params import Dependency, Parameter
from litestar.config.cors import CORSConfig
from datetime import date
from typing import Optional, Any

from .config import settings
from .database import get_db
from . import crud, schemas, models


class AuthController(Controller):
    path = "/api/auth"

    @post("/login")
    async def login(self, data: schemas.LoginRequest, db: Any = Dependency()) -> schemas.LoginResponse:
        user = crud.get_user_by_username(db, data.username)
        if not user:
            from litestar.exceptions import HTTPException
            raise HTTPException(status_code=404, detail="用户不存在")
        return schemas.LoginResponse(user=schemas.UserOut.model_validate(user))

    @get("/users")
    async def list_users(
        self,
        db: Any = Dependency(),
        role: Optional[str] = Parameter(default=None),
    ) -> list[schemas.UserOut]:
        users = crud.get_users(db, role)
        return [schemas.UserOut.model_validate(u) for u in users]


class HarvestController(Controller):
    path = "/api/harvest"

    @get("/")
    async def list_records(
        self,
        db: Any = Dependency(),
        responsible: Optional[int] = Parameter(default=None),
        priority: Optional[str] = Parameter(default=None),
        deadline_from: Optional[date] = Parameter(default=None),
        deadline_to: Optional[date] = Parameter(default=None),
        status: Optional[str] = Parameter(default=None),
        keyword: Optional[str] = Parameter(default=None),
        role: Optional[str] = Parameter(default=None),
    ) -> list[schemas.HarvestRecordOut]:
        params = schemas.FilterParams(
            responsible=responsible,
            priority=priority,
            deadline_from=deadline_from,
            deadline_to=deadline_to,
            status=status,
            keyword=keyword,
            role=role,
        )
        records = crud.list_harvest_records(db, params)
        return [schemas.HarvestRecordOut.model_validate(r) for r in records]

    @get("/statistics")
    async def statistics(self, db: Any = Dependency()) -> schemas.StatisticsOut:
        return crud.compute_statistics(db)

    @post("/")
    async def create_record(
        self,
        data: schemas.HarvestRecordCreate,
        db: Any = Dependency(),
    ) -> schemas.HarvestRecordDetail:
        record = crud.create_harvest_record(db, data)
        return schemas.HarvestRecordDetail.model_validate(record)

    @get("/{record_id:int}")
    async def get_record(
        self,
        record_id: int,
        db: Any = Dependency(),
    ) -> schemas.HarvestRecordDetail:
        record = crud.get_harvest_record(db, record_id)
        if not record:
            from litestar.exceptions import HTTPException
            raise HTTPException(status_code=404, detail="采收记录不存在")
        return schemas.HarvestRecordDetail.model_validate(record)

    @put("/{record_id:int}")
    async def update_record(
        self,
        record_id: int,
        data: schemas.HarvestRecordUpdate,
        db: Any = Dependency(),
        operator_id: Optional[int] = Parameter(default=None),
    ) -> schemas.HarvestRecordDetail:
        operator = None
        if operator_id:
            operator = crud.get_user(db, operator_id)
        record = crud.update_harvest_record(db, record_id, data, operator)
        if not record:
            from litestar.exceptions import HTTPException
            raise HTTPException(status_code=404, detail="采收记录不存在")
        return schemas.HarvestRecordDetail.model_validate(record)

    @post("/{record_id:int}/process")
    async def process_record(
        self,
        record_id: int,
        data: schemas.ProcessRequest,
        db: Any = Dependency(),
    ) -> schemas.HarvestRecordDetail:
        record = crud.process_harvest_record(db, record_id, data)
        if not record:
            from litestar.exceptions import HTTPException
            raise HTTPException(status_code=404, detail="采收记录不存在")
        return schemas.HarvestRecordDetail.model_validate(record)

    @post("/bulk-process")
    async def bulk_process(
        self,
        data: schemas.BulkProcessRequest,
        db: Any = Dependency(),
    ) -> list[dict[str, Any]]:
        return crud.bulk_process_records(db, data)

    @get("/{record_id:int}/logs")
    async def get_logs(
        self,
        record_id: int,
        db: Any = Dependency(),
    ) -> dict[str, Any]:
        ops = crud.get_operation_logs(db, record_id)
        exs = crud.get_exception_logs(db, record_id)
        return {
            "operations": [schemas.OperationLogOut.model_validate(o) for o in ops],
            "exceptions": [schemas.ExceptionLogOut.model_validate(e) for e in exs],
        }


class LogController(Controller):
    path = "/api/logs"

    @get("/operations")
    async def all_operations(
        self,
        db: Any = Dependency(),
        limit: int = Parameter(default=100),
    ) -> list[schemas.OperationLogOut]:
        logs = crud.get_all_operation_logs(db, limit=limit)
        return [schemas.OperationLogOut.model_validate(l) for l in logs]


api_router = Router(
    path="",
    route_handlers=[AuthController, HarvestController, LogController],
    dependencies={"db": Provide(get_db, sync_to_thread=True)},
)

cors_config = CORSConfig(
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    allow_credentials=True,
)

app = Litestar(
    route_handlers=[api_router],
    cors_config=cors_config,
    debug=True,
)
