package utils

import (
	"net/http"

	"github.com/labstack/echo/v4"
)

type Response struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

func Success(c echo.Context, data interface{}) error {
	return c.JSON(http.StatusOK, Response{
		Code:    0,
		Message: "success",
		Data:    data,
	})
}

func SuccessWithMessage(c echo.Context, message string, data interface{}) error {
	return c.JSON(http.StatusOK, Response{
		Code:    0,
		Message: message,
		Data:    data,
	})
}

func Error(c echo.Context, code int, message string) error {
	return c.JSON(http.StatusOK, Response{
		Code:    code,
		Message: message,
	})
}

func ErrorWithStatus(c echo.Context, httpStatus int, code int, message string) error {
	return c.JSON(httpStatus, Response{
		Code:    code,
		Message: message,
	})
}

func BadRequest(c echo.Context, message string) error {
	return ErrorWithStatus(c, http.StatusBadRequest, 400, message)
}

func Unauthorized(c echo.Context, message string) error {
	return ErrorWithStatus(c, http.StatusUnauthorized, 401, message)
}

func Forbidden(c echo.Context, message string) error {
	return ErrorWithStatus(c, http.StatusForbidden, 403, message)
}

func NotFound(c echo.Context, message string) error {
	return ErrorWithStatus(c, http.StatusNotFound, 404, message)
}

func Conflict(c echo.Context, message string) error {
	return ErrorWithStatus(c, http.StatusConflict, 409, message)
}
