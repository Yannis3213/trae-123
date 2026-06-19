import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from starlette.applications import Starlette
from starlette.routing import Route
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from database import init_db
from routers.auth import login, get_me
from routers.orders import (
    list_orders,
    get_order,
    create_order,
    dispatch_order,
    review_order,
    return_order,
    batch_import,
    get_import_result,
    list_import_batches,
    list_audit,
    audit_stats,
    export_audit,
    create_attachment,
)

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3001", "http://127.0.0.1:3001"],
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )
]

routes = [
    Route("/api/login", login, methods=["POST"]),
    Route("/api/me", get_me, methods=["GET"]),
    Route("/api/orders", list_orders, methods=["GET"]),
    Route("/api/orders", create_order, methods=["POST"]),
    Route("/api/orders/{id}", get_order, methods=["GET"]),
    Route("/api/orders/{id}/dispatch", dispatch_order, methods=["PUT"]),
    Route("/api/orders/{id}/review", review_order, methods=["PUT"]),
    Route("/api/orders/{id}/return", return_order, methods=["PUT"]),
    Route("/api/import", batch_import, methods=["POST"]),
    Route("/api/import/batches", list_import_batches, methods=["GET"]),
    Route("/api/import/{batch_id}", get_import_result, methods=["GET"]),
    Route("/api/audit", list_audit, methods=["GET"]),
    Route("/api/audit/stats", audit_stats, methods=["GET"]),
    Route("/api/audit/export", export_audit, methods=["GET"]),
    Route("/api/orders/{id}/attachments", create_attachment, methods=["POST"]),
]

init_db()

app = Starlette(
    routes=routes,
    middleware=middleware,
)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8001)
