import os
import sys
from litestar import Litestar
from litestar.config.cors import CORSConfig
from litestar.openapi import OpenAPIConfig

sys.path.insert(0, os.path.dirname(__file__))

from app.database import init_db, get_session
from app.routes.orders import (
    login,
    get_me,
    list_orders,
    get_order,
    create_order,
    correct_order,
    audit_order,
    review_order,
    upload_attachment,
    get_attachments,
    add_audit_note,
    mark_exception,
)

cors_config = CORSConfig(
    allow_origins=["http://localhost:3005", "http://127.0.0.1:3005"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

app = Litestar(
    route_handlers=[
        login,
        get_me,
        list_orders,
        get_order,
        create_order,
        correct_order,
        audit_order,
        review_order,
        upload_attachment,
        get_attachments,
        add_audit_note,
        mark_exception,
    ],
    cors_config=cors_config,
    on_startup=[init_db],
    openapi_config=OpenAPIConfig(title="社区团购平台-历史记录追溯团购订单系统", version="1.0.0"),
)

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8005))
    uvicorn.run(app, host="0.0.0.0", port=port)
