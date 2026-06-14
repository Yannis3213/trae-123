from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy import event, text
from sqlalchemy.engine import Engine

from app.config import settings
import os

os.makedirs(os.path.dirname(settings.DATABASE_URL.replace("sqlite+aiosqlite:///", "")), exist_ok=True)
os.makedirs(settings.BATCH_IMPORT_TEMP_DIR, exist_ok=True)

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    future=True,
    connect_args={"check_same_thread": False}
)

async_session = sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

Base = declarative_base()


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.close()


SCHEMA_MIGRATIONS = {
    "visitor_ledgers": [
        {"column": "visit_start_time", "type": "TIME", "default": None},
        {"column": "visit_end_time", "type": "TIME", "default": None},
        {"column": "reception_confirm_status", "type": "VARCHAR(30)", "default": "'PENDING'"},
        {"column": "departure_archive_status", "type": "VARCHAR(30)", "default": "'PENDING'"},
        {"column": "processing_result", "type": "VARCHAR(255)", "default": "NULL"},
        {"column": "batch_diff", "type": "TEXT", "default": "NULL"},
        {"column": "failure_reason", "type": "TEXT", "default": "NULL"},
    ],
    "processing_records": [
        {"column": "batch_no", "type": "VARCHAR(50)", "default": "NULL"},
        {"column": "import_source", "type": "VARCHAR(50)", "default": "NULL"},
        {"column": "batch_diff", "type": "TEXT", "default": "NULL"},
        {"column": "failure_reason", "type": "TEXT", "default": "NULL"},
        {"column": "is_batch", "type": "BOOLEAN", "default": "0"},
    ],
    "audit_remarks": [
        {"column": "batch_no", "type": "VARCHAR(50)", "default": "NULL"},
        {"column": "import_source", "type": "VARCHAR(50)", "default": "NULL"},
        {"column": "batch_diff", "type": "TEXT", "default": "NULL"},
        {"column": "failure_reason", "type": "TEXT", "default": "NULL"},
    ],
}


async def _apply_schema_migrations():
    async with engine.begin() as conn:
        for table_name, columns in SCHEMA_MIGRATIONS.items():
            result = await conn.execute(text(f"PRAGMA table_info({table_name})"))
            existing_columns = {row[1] for row in result.fetchall()}

            for col_info in columns:
                col_name = col_info["column"]
                if col_name not in existing_columns:
                    default_sql = f"DEFAULT {col_info['default']}" if col_info["default"] is not None else ""
                    alter_sql = f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_info['type']} {default_sql}"
                    try:
                        await conn.execute(text(alter_sql))
                        print(f"  → Schema migration: added {table_name}.{col_name}")
                    except Exception as e:
                        print(f"  ⚠ Schema migration warning: {table_name}.{col_name}: {e}")


async def get_db() -> AsyncSession:
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _apply_schema_migrations()
