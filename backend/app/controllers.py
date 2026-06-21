from __future__ import annotations

from typing import Optional

from litestar import Controller, get, post
from litestar.params import Parameter

from .auth import authenticate
from .dependencies import CurrentUserDep, RequireRole
from .schemas import (
    LoginIn, LoginOut, UserOut,
    TreatmentPlanCreate, TreatmentPlanOut, TreatmentPlanDetail,
    StatusTransitionIn, CorrectionIn, ReviewIn,
)
from .services import (
    list_plans, get_plan_detail, create_plan,
    doctor_process, correct_plan, director_review,
)


class AuthController(Controller):
    path = "/api/auth"

    @post("/login")
    async def login(self, data: LoginIn) -> LoginOut:
        result = authenticate(data.username, data.password)
        if not result:
            from litestar.exceptions import NotAuthorizedException
            raise NotAuthorizedException("用户名或密码错误")
        return LoginOut(token=result["token"], user=UserOut(**result["user"]))


class MeController(Controller):
    path = "/api/auth"
    dependencies = {"current_user": CurrentUserDep}

    @get("/me")
    async def me(self, current_user: UserOut) -> UserOut:
        return current_user


class PlanController(Controller):
    path = "/api/plans"
    tags = ["治疗计划单"]
    dependencies = {"current_user": CurrentUserDep}

    @get("/")
    async def list(
        self,
        current_user: UserOut,
        status: Optional[str] = Parameter(default=None, description="按状态筛选"),
    ) -> list[TreatmentPlanOut]:
        return list_plans(current_user, status)

    @get("/{plan_id:int}")
    async def detail(
        self,
        plan_id: int,
        current_user: UserOut,
    ) -> TreatmentPlanDetail:
        return get_plan_detail(plan_id)

    @post("/", guards=[RequireRole("reception")])
    async def create(
        self,
        data: TreatmentPlanCreate,
        current_user: UserOut,
    ) -> TreatmentPlanOut:
        return create_plan(data, current_user)

    @post("/{plan_id:int}/correct", guards=[RequireRole("reception")])
    async def correct(
        self,
        plan_id: int,
        data: CorrectionIn,
        current_user: UserOut,
    ) -> TreatmentPlanDetail:
        return correct_plan(plan_id, data, current_user)

    @post("/{plan_id:int}/process", guards=[RequireRole("doctor")])
    async def process(
        self,
        plan_id: int,
        data: StatusTransitionIn,
        current_user: UserOut,
    ) -> TreatmentPlanDetail:
        return doctor_process(plan_id, data, current_user)

    @post("/{plan_id:int}/review", guards=[RequireRole("director")])
    async def review(
        self,
        plan_id: int,
        data: ReviewIn,
        current_user: UserOut,
    ) -> TreatmentPlanDetail:
        return director_review(plan_id, data, current_user)
