package controller

import (
	"net/http"
	"strconv"

	"pest-control-system/internal/middleware"
	"pest-control-system/internal/model"
	"pest-control-system/internal/service"

	"github.com/labstack/echo/v4"
)

type Controller struct {
	Svc *service.Service
}

func NewController(svc *service.Service) *Controller {
	return &Controller{Svc: svc}
}

func (c *Controller) Login(ctx echo.Context) error {
	var req model.LoginRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.Username == "" || req.Password == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "用户名和密码不能为空"})
	}

	resp, err := c.Svc.Login(&req)
	if err != nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": resp})
}

func (c *Controller) ListForms(ctx echo.Context) error {
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}

	status := ctx.QueryParam("status")
	page, _ := strconv.Atoi(ctx.QueryParam("page"))
	size, _ := strconv.Atoi(ctx.QueryParam("size"))

	result, err := c.Svc.ListForms(claims.Role, claims.UserID, status, page, size)
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": result})
}

func (c *Controller) GetForm(ctx echo.Context) error {
	id := ctx.Param("id")
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}

	result, err := c.Svc.GetForm(id, claims.Role, claims.UserID)
	if err != nil {
		return ctx.JSON(http.StatusNotFound, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": result})
}

func (c *Controller) CreateForm(ctx echo.Context) error {
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}
	if claims.Role != "registrar" {
		return ctx.JSON(http.StatusForbidden, map[string]string{"error": "只有登记员可以创建表单"})
	}

	var req model.CreateFormRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.Title == "" || req.Location == "" || req.PestType == "" || req.Severity == "" || req.Deadline == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "必填字段不能为空"})
	}

	form, err := c.Svc.CreateForm(&req, claims.UserID, claims.Name)
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusCreated, map[string]interface{}{"data": form})
}

func (c *Controller) AdvanceForm(ctx echo.Context) error {
	id := ctx.Param("id")
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}

	var req model.AdvanceRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.Action == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "操作类型不能为空"})
	}

	err := c.Svc.AdvanceForm(id, &req, claims.UserID, claims.Name, claims.Role)
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]string{"data": "操作成功"})
}

func (c *Controller) SupplementForm(ctx echo.Context) error {
	id := ctx.Param("id")
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}
	if claims.Role != "registrar" {
		return ctx.JSON(http.StatusForbidden, map[string]string{"error": "只有登记员可以补充材料"})
	}

	var req model.SupplementRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.Section == "" || req.Content == "" || req.Reason == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "补充内容不完整"})
	}

	err := c.Svc.SupplementForm(id, &req, claims.Name)
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]string{"data": "补充成功"})
}

func (c *Controller) MarkException(ctx echo.Context) error {
	id := ctx.Param("id")
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}
	if claims.Role != "reviewer" {
		return ctx.JSON(http.StatusForbidden, map[string]string{"error": "只有审核员可以标记异常"})
	}

	var req model.ExceptionRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.ExceptionType == "" || req.Reason == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "异常类型和原因不能为空"})
	}

	err := c.Svc.MarkException(id, &req, claims.Name)
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]string{"data": "标记异常成功"})
}

func (c *Controller) BatchAdvance(ctx echo.Context) error {
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}
	if claims.Role != "reviewer" && claims.Role != "approver" {
		return ctx.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	var req model.BatchRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if len(req.FormIDs) == 0 || req.Action == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "表单ID和操作类型不能为空"})
	}

	results := c.Svc.BatchAdvance(&req, claims.UserID, claims.Name, claims.Role)
	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": results})
}

func (c *Controller) GetTimeline(ctx echo.Context) error {
	id := ctx.Param("id")

	events, err := c.Svc.GetTimeline(id)
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": events})
}

func (c *Controller) GetAuditNotes(ctx echo.Context) error {
	id := ctx.Param("id")

	notes, err := c.Svc.GetAuditNotes(id)
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"data": notes})
}

func (c *Controller) AddAuditNote(ctx echo.Context) error {
	id := ctx.Param("id")
	claims := middleware.GetClaims(ctx)
	if claims == nil {
		return ctx.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
	}

	var req model.AuditNoteRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.Content == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "备注内容不能为空"})
	}

	err := c.Svc.AddAuditNote(id, req.Content, claims.Name, claims.Role)
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]string{"data": "添加备注成功"})
}
