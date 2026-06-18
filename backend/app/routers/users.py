from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from ..database import get_db
from .. import schemas, auth, services

router = APIRouter(prefix="/api/users", tags=["用户"])


@router.get("", response_model=List[schemas.UserResponse])
async def list_users(
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    return services.list_users(db)
