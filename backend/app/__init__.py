from .models import init_db, seed_db


def on_startup() -> None:
    init_db()
    seed_db()
