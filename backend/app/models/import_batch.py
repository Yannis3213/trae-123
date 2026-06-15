from sqlalchemy import Column, Integer, String, DateTime, Text
from sqlalchemy.sql import func

from app.db.database import Base


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    batch_no = Column(String(50), unique=True, index=True, nullable=False)
    import_source = Column(String(100))
    file_name = Column(String(255))
    
    total_count = Column(Integer, default=0)
    success_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    conflict_count = Column(Integer, default=0)
    
    import_time = Column(DateTime(timezone=True), server_default=func.now())
    importer = Column(String(50))
    
    error_details = Column(Text)
    conflict_details = Column(Text)
    
    data_time = Column(DateTime)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
