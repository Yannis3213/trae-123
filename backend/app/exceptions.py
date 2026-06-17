from fastapi import HTTPException, status


class BusinessException(HTTPException):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(status_code=status_code, detail={"code": code, "message": message})
        self.code = code
        self.message = message


class MissingEvidenceException(BusinessException):
    def __init__(self, application_id: str, message: str = "缺少必要证据"):
        super().__init__(code="missing_evidence", message=f"{application_id}: {message}")


class UnauthorizedException(BusinessException):
    def __init__(self, application_id: str, message: str = "无权限执行此操作"):
        super().__init__(code="unauthorized", message=f"{application_id}: {message}", status_code=403)


class OldVersionException(BusinessException):
    def __init__(self, application_id: str, message: str = "数据版本已过期，请刷新后重试"):
        super().__init__(code="old_version", message=f"{application_id}: {message}")


class StatusConflictException(BusinessException):
    def __init__(self, application_id: str, current_status: str, target_status: str):
        super().__init__(
            code="status_conflict",
            message=f"{application_id}: 当前状态 {current_status} 无法流转到 {target_status}"
        )


class ApplicationNotFoundException(BusinessException):
    def __init__(self, application_id: str):
        super().__init__(code="not_found", message=f"试驾申请 {application_id} 不存在", status_code=404)


class AuthenticationFailedException(BusinessException):
    def __init__(self, message: str = "用户名或密码错误"):
        super().__init__(code="auth_failed", message=message, status_code=401)
