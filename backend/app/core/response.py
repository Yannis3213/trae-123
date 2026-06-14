from typing import Any, Optional, Generic, TypeVar
from pydantic import BaseModel

T = TypeVar('T')

class ApiResponse(BaseModel, Generic[T]):
    code: int = 0
    message: str = "success"
    data: Optional[T] = None

def success(data: Any = None, message: str = "success") -> dict:
    return {"code": 0, "message": message, "data": data}

def fail(message: str, code: int = 400, data: Any = None) -> dict:
    return {"code": code, "message": message, "data": data}
