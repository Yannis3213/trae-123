package controller

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"

	"fresh-purchase-server/internal/model"
	"fresh-purchase-server/internal/service"

	"github.com/gin-gonic/gin"
)

type OrderController struct {
	orderService *service.OrderService
}

func NewOrderController(orderService *service.OrderService) *OrderController {
	return &OrderController{orderService: orderService}
}

func (ctrl *OrderController) ListOrders(c *gin.Context) {
	var query model.OrderListQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "参数错误"})
		return
	}

	userID := c.GetInt64("user_id")
	role := c.GetString("role")

	result, err := ctrl.orderService.ListOrders(query, userID, role)
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "success", Data: result})
}

func (ctrl *OrderController) GetOrderDetail(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "无效的订单ID"})
		return
	}

	userID := c.GetInt64("user_id")
	role := c.GetString("role")

	result, err := ctrl.orderService.GetOrderDetail(id, userID, role)
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "success", Data: result})
}

func (ctrl *OrderController) CreateOrder(c *gin.Context) {
	var req model.CreateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "请求参数错误"})
		return
	}

	userID := c.GetInt64("user_id")

	order, err := ctrl.orderService.CreateOrder(req, userID)
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "创建成功", Data: order})
}

func (ctrl *OrderController) ActionOnOrder(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "无效的订单ID"})
		return
	}

	var req model.ActionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "请求参数错误"})
		return
	}

	userID := c.GetInt64("user_id")

	if err := ctrl.orderService.ActionOnOrder(id, req, userID); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "操作成功"})
}

func (ctrl *OrderController) BatchAction(c *gin.Context) {
	var body struct {
		OrderIDs    []int64 `json:"order_ids" binding:"required,min=1"`
		Action      string  `json:"action" binding:"required"`
		Detail      string  `json:"detail"`
		FailureType string  `json:"failure_type"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "请求参数错误"})
		return
	}

	action := body.Action
	if len(action) > 6 && action[:6] == "batch_" {
		action = action[6:]
	}

	userID := c.GetInt64("user_id")

	if err := ctrl.orderService.BatchAction(body.OrderIDs, action, body.Detail, body.FailureType, userID); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "批量操作成功"})
}

func (ctrl *OrderController) UploadAttachment(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "无效的订单ID"})
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "请上传文件"})
		return
	}
	defer file.Close()

	uploadDir := filepath.Join("data", "uploads", strconv.FormatInt(id, 10))
	if err := os.MkdirAll(uploadDir, 0755); err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: "创建上传目录失败"})
		return
	}

	filePath := filepath.Join(uploadDir, header.Filename)
	dst, err := os.Create(filePath)
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: "保存文件失败"})
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: "保存文件失败"})
		return
	}

	ext := filepath.Ext(header.Filename)
	fileType := "other"
	switch ext {
	case ".pdf":
		fileType = "pdf"
	case ".jpg", ".jpeg", ".png", ".gif":
		fileType = "image"
	case ".xls", ".xlsx":
		fileType = "excel"
	case ".doc", ".docx":
		fileType = "word"
	}

	userID := c.GetInt64("user_id")

	evidenceIDStr := c.PostForm("evidence_id")
	evidenceID, _ := strconv.ParseInt(evidenceIDStr, 10, 64)

	if err := ctrl.orderService.UploadAttachment(id, evidenceID, header.Filename, filePath, fileType, userID); err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "上传成功"})
}

func (ctrl *OrderController) GetEvidence(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "无效的订单ID"})
		return
	}

	userID := c.GetInt64("user_id")
	role := c.GetString("role")

	evidence, err := ctrl.orderService.GetEvidenceSummaries(id, userID, role)
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "success", Data: evidence})
}

func (ctrl *OrderController) GetStatistics(c *gin.Context) {
	stats, err := ctrl.orderService.GetStatistics()
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: fmt.Sprintf("获取统计信息失败: %v", err)})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "success", Data: stats})
}

func (ctrl *OrderController) GetDemoExamples(c *gin.Context) {
	examples, err := ctrl.orderService.GetDemoExamples()
	if err != nil {
		c.JSON(500, model.ApiResponse{Code: 500, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "success", Data: examples})
}
