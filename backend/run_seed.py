import sys
sys.path.insert(0, '.')
from app.seed import init_db

try:
    init_db()
    print("Seed completed successfully")
except Exception as e:
    print(f"Seed error: {type(e).__name__}: {e}")
    import traceback
    traceback.print_exc()
