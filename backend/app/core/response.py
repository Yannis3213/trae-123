from typing import Any, Optional, Dict
from litestar import Response


def success(data: Any = None, message: str = "success", code: int = 200) -> Response:
    return Response(
        content={
            "code": code,
            "message": message,
            "data": data,
        },
        status_code=code,
    )


def error(code: int = 400, message: str = "error", data: Any = None) -> Response:
    return Response(
        content={
            "code": code,
            "message": message,
            "data": data,
        },
        status_code=code,
    )


def paginated(data: Any, total: int, page: int, page_size: int, message: str = "success") -> Response:
    total_pages = (total + page_size - 1) // page_size
    return Response(
        content={
            "code": 200,
            "message": message,
            "data": {
                "items": data,
                "total": total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            },
        },
        status_code=200,
    )


def batch_response(results: list, success_count: int, failed_count: int, message: str = "success") -> Response:
    return Response(
        content={
            "code": 200,
            "message": message,
            "data": {
                "results": results,
                "success_count": success_count,
                "failed_count": failed_count,
            },
        },
        status_code=200,
    )
