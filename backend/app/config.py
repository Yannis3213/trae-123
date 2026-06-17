from __future__ import annotations

from pathlib import Path

BASE_DIR = Path(__file__).parent.parent
DATABASE_URL = f"sqlite+aiosqlite:///{BASE_DIR / 'after_sale.db'}"
