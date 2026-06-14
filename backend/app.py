from __future__ import annotations

from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.di import Provide
from database import init_db, get_session
from seed import seed
from routes import (
    login, get_current_user, list_bills, get_stats, get_bill,
    create_bill, process_bill, batch_process, add_attachment,
    add_audit_note, overdue_push,
)


cors_config = CORSConfig(
    allow_origins=[
        "http://localhost:31010",
        "http://127.0.0.1:31010",
        "http://localhost:3101",
        "http://127.0.0.1:3101",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)


async def on_startup():
    await init_db()
    await seed()


app = Litestar(
    route_handlers=[
        login, get_current_user, list_bills, get_stats, get_bill,
        create_bill, process_bill, batch_process, add_attachment,
        add_audit_note, overdue_push,
    ],
    dependencies={"session": Provide(get_session)},
    cors_config=cors_config,
    on_startup=[on_startup],
)
