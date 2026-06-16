from .auth import router as auth_router
from .events import router as events_router
from .registrations import router as registrations_router
from .checkins import router as checkins_router
from .activity_forms import router as activity_forms_router
from .batch import router as batch_router
from .audit import router as audit_router

__all__ = [
    "auth_router",
    "events_router",
    "registrations_router",
    "checkins_router",
    "activity_forms_router",
    "batch_router",
    "audit_router",
]
