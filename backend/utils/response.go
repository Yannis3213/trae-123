package utils

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

type Response struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data"`
}

func Success(c *gin.Context, data interface{}) {
	c.JSON(http.StatusOK, Response{
		Code:    0,
		Message: "success",
		Data:    data,
	})
}

func Error(c *gin.Context, code int, message string) {
	c.JSON(http.StatusOK, Response{
		Code:    code,
		Message: message,
		Data:    nil,
	})
}

func ErrorWithStatus(c *gin.Context, httpStatus int, code int, message string) {
	c.JSON(httpStatus, Response{
		Code:    code,
		Message: message,
		Data:    nil,
	})
}

const (
	ErrCodeSuccess          = 0
	ErrCodeUnauthorized     = 401
	ErrCodeForbidden        = 403
	ErrCodeNotFound         = 404
	ErrCodeBadRequest       = 400
	ErrCodeConflict         = 409
	ErrCodeInternal         = 500
	ErrCodeVersionConflict  = 4091
	ErrCodeStatusConflict   = 4092
	ErrCodePermission       = 4031
	ErrCodeMissingEvidence  = 4001
	ErrCodeMaterial         = 4002
	ErrCodeTimeLimit        = 4003
	ErrCodeBatchError       = 4004
	ErrCodeFileFormat       = 4005
)

const (
	ErrMsgMaterial     = "材料异常"
	ErrMsgPermission   = "权限异常"
	ErrMsgTimeLimit    = "时限异常"
	ErrMsgStatus       = "状态异常"
	ErrMsgVersion      = "版本冲突"
	ErrMsgNotFound     = "资源不存在"
	ErrMsgBadRequest   = "请求参数错误"
	ErrMsgInternal     = "服务器内部错误"
	ErrMsgUnauthorized = "未授权"
	ErrMsgForbidden    = "禁止访问"
)
