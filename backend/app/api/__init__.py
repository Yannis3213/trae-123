from app.api.inspections import inspections_router
from app.api.attachments import attachments_router
from app.api.records import records_router
from app.api.auth import AuthController
from app.api.users import UsersController

__all__ = [
    "inspections_router",
    "attachments_router",
    "records_router",
    "AuthController",
    "UsersController",
]
