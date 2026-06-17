import sys
sys.path.insert(0, '.')
from app.database import SessionLocal
from app.models import UpgradeComplaint, OperationLog

db = SessionLocal()
try:
    complaints = db.query(UpgradeComplaint).all()
    print(f'Total complaints in DB: {len(complaints)}')
    for c in complaints:
        print(f'  {c.id}: {c.complaint_no} | {c.customer_name} | status={c.status} | comp={c.compensation_amount}')

    print()
    ops = db.query(OperationLog).filter(OperationLog.extra_data.isnot(None)).all()
    print(f'Operations with extra_data: {len(ops)}')
    for op in ops:
        print(f'  Complaint {op.complaint_id}: {op.action} | {op.extra_data}')
finally:
    db.close()
