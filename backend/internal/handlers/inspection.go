package handlers

import (
	"net/http"
	"strconv"

	"trae-123-inspection/internal/middleware"
	"trae-123-inspection/internal/models"
	"trae-123-inspection/internal/service"

	"github.com/labstack/echo/v4"
)

type InspectionHandler struct{}

func NewInspectionHandler() *InspectionHandler {
	return &InspectionHandler{}
}

func (h *InspectionHandler) GetList(c echo.Context) error {
	user := middleware.GetUser(c)

	var query models.OrderListQuery
	if err := c.Bind(&query); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_QUERY",
			Message: "查询参数错误",
		})
	}

	resp, err := service.GetOrderList(&query, user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "QUERY_FAILED",
			Message: "查询失败",
		})
	}

	return c.JSON(http.StatusOK, resp)
}

func (h *InspectionHandler) GetDetail(c echo.Context) error {
	user := middleware.GetUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_ID",
			Message: "无效的ID",
		})
	}

	resp, err := service.GetOrderDetail(id, user)
	if err != nil {
		if e, ok := err.(*service.ErrorWithCode); ok {
			status := http.StatusInternalServerError
			if e.Code == "ORDER_NOT_FOUND" {
				status = http.StatusNotFound
			}
			return c.JSON(status, models.ErrorResponse{
				Code:    e.Code,
				Message: e.Message,
				Details: e.Details,
			})
		}
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "QUERY_FAILED",
			Message: "查询失败",
		})
	}

	return c.JSON(http.StatusOK, resp)
}

func (h *InspectionHandler) Create(c echo.Context) error {
	user := middleware.GetUser(c)

	var req models.OrderCreateRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	if req.LineName == "" || req.InspectionDate == "" || req.Inspector == "" || req.DueDate == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "MISSING_PARAMS",
			Message: "线路名称、巡检日期、巡检员、到期日期不能为空",
		})
	}

	order, err := service.CreateOrder(&req, user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "CREATE_FAILED",
			Message: "创建失败",
		})
	}

	return c.JSON(http.StatusCreated, order)
}

func (h *InspectionHandler) Update(c echo.Context) error {
	user := middleware.GetUser(c)

	var req models.OrderUpdateRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	order, err := service.UpdateOrder(&req, user)
	if err != nil {
		if e, ok := err.(*service.ErrorWithCode); ok {
			status := http.StatusBadRequest
			switch e.Code {
			case "ORDER_NOT_FOUND":
				status = http.StatusNotFound
			case "VERSION_MISMATCH", "STATUS_CONFLICT":
				status = http.StatusConflict
			case "PERMISSION_DENIED":
				status = http.StatusForbidden
			}
			return c.JSON(status, models.ErrorResponse{
				Code:    e.Code,
				Message: e.Message,
				Details: e.Details,
			})
		}
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "UPDATE_FAILED",
			Message: "更新失败",
		})
	}

	return c.JSON(http.StatusOK, order)
}

func (h *InspectionHandler) Action(c echo.Context) error {
	user := middleware.GetUser(c)

	var req models.OrderActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	order, err := service.OrderAction(&req, user)
	if err != nil {
		if e, ok := err.(*service.ErrorWithCode); ok {
			status := http.StatusBadRequest
			switch e.Code {
			case "ORDER_NOT_FOUND":
				status = http.StatusNotFound
			case "VERSION_MISMATCH", "STATUS_CONFLICT", "INVALID_TRANSITION":
				status = http.StatusConflict
			case "PERMISSION_DENIED", "NOT_ASSIGNED_TO_YOU":
				status = http.StatusForbidden
			case "MISSING_INSPECTION_MATERIAL", "MISSING_RECTIFICATION_EVIDENCE":
				status = http.StatusBadRequest
			case "EXCEPTION_OVERDUE", "RECTIFICATION_OVERDUE":
				status = http.StatusBadRequest
			}
			return c.JSON(status, models.ErrorResponse{
				Code:    e.Code,
				Message: e.Message,
				Details: e.Details,
			})
		}
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "ACTION_FAILED",
			Message: "操作失败",
		})
	}

	return c.JSON(http.StatusOK, order)
}

func (h *InspectionHandler) BatchAction(c echo.Context) error {
	user := middleware.GetUser(c)

	var req models.BatchActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	if len(req.IDs) == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "MISSING_PARAMS",
			Message: "请选择要操作的单据",
		})
	}

	resp, err := service.BatchAction(&req, user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "BATCH_ACTION_FAILED",
			Message: "批量操作失败",
		})
	}

	return c.JSON(http.StatusOK, resp)
}

func (h *InspectionHandler) AddRecord(c echo.Context) error {
	user := middleware.GetUser(c)

	var req models.RecordCreateRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	if req.OrderID == 0 || req.RecordType == "" || req.Content == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "MISSING_PARAMS",
			Message: "订单ID、记录类型、内容不能为空",
		})
	}

	record, err := service.AddRecord(&req, user)
	if err != nil {
		if e, ok := err.(*service.ErrorWithCode); ok {
			status := http.StatusBadRequest
			switch e.Code {
			case "ORDER_NOT_FOUND":
				status = http.StatusNotFound
			case "PERMISSION_DENIED":
				status = http.StatusForbidden
			}
			return c.JSON(status, models.ErrorResponse{
				Code:    e.Code,
				Message: e.Message,
				Details: e.Details,
			})
		}
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "ADD_RECORD_FAILED",
			Message: "添加记录失败",
		})
	}

	return c.JSON(http.StatusCreated, record)
}

func (h *InspectionHandler) GetStatistics(c echo.Context) error {
	user := middleware.GetUser(c)

	stats, err := service.GetStatistics(user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "QUERY_FAILED",
			Message: "查询统计失败",
		})
	}

	return c.JSON(http.StatusOK, stats)
}

func (h *InspectionHandler) GetDeadlineWarnings(c echo.Context) error {
	user := middleware.GetUser(c)

	warnings, err := service.GetDeadlineWarnings(user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "QUERY_FAILED",
			Message: "查询预警失败",
		})
	}

	return c.JSON(http.StatusOK, warnings)
}

func (h *InspectionHandler) TestGetAllOrders(c echo.Context) error {
	orders, err := service.GetAllOrdersForDirectAPITest()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "QUERY_FAILED",
			Message: "查询失败",
		})
	}

	return c.JSON(http.StatusOK, orders)
}
