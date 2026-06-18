from litestar import Litestar
from litestar.config.cors import CORSConfig
from app.database import Base, engine
from app.routes.auth import AuthController
from app.routes.reports import ReportsController
from app.routes.audit import AuditController
from app.routes.corrections import CorrectionsController


def on_startup():
    Base.metadata.create_all(bind=engine)


cors_config = CORSConfig(
    allow_origins=["http://localhost:3005", "http://127.0.0.1:3005"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
)

app = Litestar(
    route_handlers=[
        AuthController,
        ReportsController,
        AuditController,
        CorrectionsController,
    ],
    cors_config=cors_config,
    debug=True,
    on_startup=[on_startup],
)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8005)
