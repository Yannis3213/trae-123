#!/usr/bin/env python3
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from app.init_db import init_db

if __name__ == "__main__":
    init_db()
    print("数据库初始化完成。")
