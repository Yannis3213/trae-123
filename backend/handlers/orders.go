package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"after-sales-backend/db"
	"after-sales-backend/middleware"
	"after-sales-backend/models"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
)

type CreateOrderRequest struct {
	OrderNo      string  `json:"order_no"`
	LiveStreamID string  `json:"live_stream_id"`
	ProductID    string  `json:"product_id"`
	ProductName  string  `json:"product_name"`
	BuyerID      string  `json:"buyer_id"`
	BuyerName    string  `json:"buyer_name"`
	RefundAmount float64 `json:"refund_amount"`
	Reason       string  `json:"reason"`
}

type AcceptRequest struct {
	Version int `json:"version"`
}

type ProcessRequest struct {
	Version         int      `json:"version"`
	Action          string   `json:"action"`
	EvidenceFiles   []string `json:"evidence_files"`
	Remark          string   `json:"remark"`
	ExceptionReason string   `json:"exception_reason"`
}

type ReviewRequest struct {
	Version       int      `json:"version"`
	Action        string   `json:"action"`
	EvidenceFiles []string `json:"evidence_files"`
	Remark        string   `json:"remark"`
}

type CorrectRequest struct {
	Version int                    `json:"version"`
	Updates map[string]interface{} `json:"updates"`
	Remark  string                 `json:"remark"`
}

type ListQuery struct {
	Status    string `query:"status"`
	Keyword   string `query:"keyword"`
	Handler   string `query:"handler"`
	IsOverdue *bool  `query:"is_overdue"`
	Page      int    `query:"page"`
	PageSize  int    `query:"page_size"`
}

func ListOrders(c echo.Context) error {
	q := ListQuery{}
	c.Bind(&q)

	query := `SELECT id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
	 refund_amount, reason, status, current_handler, version, is_overdue, deadline_at,
	 created_by, created_at, updated_at, import_batch_id
	 FROM after_sales_orders WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if q.Status != "" {
		query += fmt.Sprintf(" AND status = $%d", argIdx)
		args = append(args, q.Status)
		argIdx++
	}
	if q.Handler != "" {
		query += fmt.Sprintf(" AND current_handler = $%d", argIdx)
		args = append(args, q.Handler)
		argIdx++
	}
	if q.IsOverdue != nil {
		query += fmt.Sprintf(" AND is_overdue = $%d", argIdx)
		ov := 0
		if *q.IsOverdue {
			ov = 1
		}
		args = append(args, ov)
		argIdx++
	}
	if q.Keyword != "" {
		kw := "%" + q.Keyword + "%"
		query += fmt.Sprintf(" AND (order_no LIKE $%d OR product_name LIKE $%d OR buyer_name LIKE $%d)",
			argIdx, argIdx+1, argIdx+2)
		args = append(args, kw, kw, kw)
		argIdx += 3
	}

	query += " ORDER BY created_at DESC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败: "+err.Error()))
	}
	defer rows.Close()

	var orders []models.AfterSalesOrder
	for rows.Next() {
		var o models.AfterSalesOrder
		var importBatchID sql.NullString
		err := rows.Scan(
			&o.ID, &o.OrderNo, &o.LiveStreamID, &o.ProductID, &o.ProductName,
			&o.BuyerID, &o.BuyerName, &o.RefundAmount, &o.Reason, &o.Status,
			&o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt,
			&o.CreatedBy, &o.CreatedAt, &o.UpdatedAt, &importBatchID,
		)
		if err != nil {
			continue
		}
		if importBatchID.Valid {
			o.ImportBatchID = &importBatchID.String
		}
		checkOverdue(&o)
		orders = append(orders, o)
	}

	total := len(orders)

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"list":  orders,
		"total": total,
	}))
}

func GetOrderDetail(c echo.Context) error {
	id := c.Param("id")

	var o models.AfterSalesOrder
	var importBatchID sql.NullString
	err := db.DB.QueryRow(`
		SELECT id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
		 refund_amount, reason, status, current_handler, version, is_overdue, deadline_at,
		 created_by, created_at, updated_at, import_batch_id
		FROM after_sales_orders WHERE id = ?
	`, id).Scan(
		&o.ID, &o.OrderNo, &o.LiveStreamID, &o.ProductID, &o.ProductName,
		&o.BuyerID, &o.BuyerName, &o.RefundAmount, &o.Reason, &o.Status,
		&o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt,
		&o.CreatedBy, &o.CreatedAt, &o.UpdatedAt, &importBatchID,
	)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "售后处理单不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败: "+err.Error()))
	}
	if importBatchID.Valid {
		o.ImportBatchID = &importBatchID.String
	}
	checkOverdue(&o)

	attachments := queryAttachments(id)
	records := queryProcessRecords(id)
	auditNotes := queryAuditNotes(id)
	exceptions := queryExceptionReasons(id)

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"order":        o,
		"attachments":  attachments,
		"records":      records,
		"audit_notes":  auditNotes,
		"exceptions":   exceptions,
	}))
}

func CreateOrder(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}
	if user.Role != models.RoleRegistrar && user.Role != models.RoleAdmin {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：只有售后处理登记员或管理员可以新建售后处理单"))
	}

	var req CreateOrderRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	if strings.TrimSpace(req.OrderNo) == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少必填项：售后处理单号不能为空"))
	}
	if req.ProductName == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少必填项：商品名称不能为空"))
	}
	if req.BuyerName == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少必填项：买家姓名不能为空"))
	}
	if req.RefundAmount <= 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少必填项：退款金额必须大于0"))
	}

	var exists int
	db.DB.QueryRow("SELECT COUNT(*) FROM after_sales_orders WHERE order_no = ?", req.OrderNo).Scan(&exists)
	if exists > 0 {
		return c.JSON(http.StatusConflict, models.ErrorResponse(409,
			"重复提交：售后处理单号 ["+req.OrderNo+"] 已存在，请勿重复创建"))
	}

	now := time.Now()
	order := models.AfterSalesOrder{
		ID:             "o_" + uuid.New().String()[:8],
		OrderNo:        req.OrderNo,
		LiveStreamID:   req.LiveStreamID,
		ProductID:      req.ProductID,
		ProductName:    req.ProductName,
		BuyerID:        req.BuyerID,
		BuyerName:      req.BuyerName,
		RefundAmount:   req.RefundAmount,
		Reason:         req.Reason,
		Status:         models.StatusPendingAccept,
		CurrentHandler: models.RoleAuditor,
		Version:        1,
		IsOverdue:      false,
		DeadlineAt:     now.Add(24 * time.Hour),
		CreatedBy:      user.ID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	_, err := db.DB.Exec(`
		INSERT INTO after_sales_orders
		(id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
		 refund_amount, reason, status, current_handler, version, is_overdue,
		 deadline_at, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, order.ID, order.OrderNo, order.LiveStreamID, order.ProductID, order.ProductName,
		order.BuyerID, order.BuyerName, order.RefundAmount, order.Reason,
		order.Status, order.CurrentHandler, order.Version, 0,
		order.DeadlineAt, order.CreatedBy, order.CreatedAt, order.UpdatedAt,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "创建失败: "+err.Error()))
	}

	addAuditNote(order.ID, models.AuditNoteComment, "售后处理单创建成功，流转至审核主管处理", user)

	return c.JSON(http.StatusOK, models.SuccessResponse(order))
}

func AcceptOrder(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}

	id := c.Param("id")
	var req AcceptRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	var o models.AfterSalesOrder
	err = tx.QueryRow(`
		SELECT id, order_no, status, current_handler, version, is_overdue, deadline_at
		FROM after_sales_orders WHERE id = ?
	`, id).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "售后处理单不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, err.Error()))
	}

	if o.Version != req.Version {
		recordException(o.ID, models.ExStatusConflict,
			"版本冲突",
			fmt.Sprintf("提交版本 v%d 与当前版本 v%d 不一致，可能已被他人修改，请刷新后重试", req.Version, o.Version),
		)
		return c.JSON(http.StatusConflict, models.ErrorResponse(409,
			fmt.Sprintf("状态冲突/版本冲突：当前版本 v%d，您提交的版本 v%d 已过期，请刷新后重试", o.Version, req.Version)))
	}

	checkOverdue(&o)
	if o.IsOverdue {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"超期未处理：此单已超期，无法接单。截止时间: "+o.DeadlineAt.Format("2006-01-02 15:04:05")))
	}

	allowed := false
	newStatus := o.Status
	newHandler := o.CurrentHandler
	actionName := ""

	if user.Role == models.RoleAuditor && o.Status == models.StatusPendingAccept {
		allowed = true
		newStatus = models.StatusAccepted
		newHandler = models.RoleAuditor
		actionName = "接单"
	}
	if user.Role == models.RoleReviewer && o.Status == models.StatusPendingReview {
		allowed = true
		newStatus = models.StatusPendingReview
		newHandler = models.RoleReviewer
		actionName = "复核接单"
	}

	if !allowed {
		recordException(o.ID, models.ExUnauthorized,
			"越权接单",
			fmt.Sprintf("角色[%s]在状态[%s]下无权接单，当前处理角色应为[%s]", user.Role, o.Status, o.CurrentHandler),
		)
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：当前角色 ["+string(user.Role)+"] 在状态 ["+string(o.Status)+"] 下无权接单"))
	}

	now := time.Now()
	newVersion := o.Version + 1
	_, err = tx.Exec(`
		UPDATE after_sales_orders
		SET status = ?, current_handler = ?, version = ?, updated_at = ?
		WHERE id = ?
	`, newStatus, newHandler, newVersion, now, id,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新失败: "+err.Error()))
	}

	addProcessRecordTx(tx, o, actionName, o.Status, newStatus, user, nil, nil, "已接单，开始处理", newVersion)

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	o.Status = newStatus
	o.CurrentHandler = newHandler
	o.Version = newVersion
	o.UpdatedAt = now

	return c.JSON(http.StatusOK, models.SuccessResponse(o))
}

func ProcessOrder(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}
	if user.Role != models.RoleAuditor && user.Role != models.RoleAdmin {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：只有售后处理审核主管才能办理"))
	}

	id := c.Param("id")
	var req ProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	var o models.AfterSalesOrder
	err = tx.QueryRow(`
		SELECT id, order_no, status, current_handler, version, is_overdue, deadline_at
		FROM after_sales_orders WHERE id = ?
	`, id).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "售后处理单不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, err.Error()))
	}

	if o.Version != req.Version {
		recordException(o.ID, models.ExStatusConflict,
			"版本冲突",
			fmt.Sprintf("提交版本 v%d 与当前版本 v%d 不一致，可能已被他人修改", req.Version, o.Version),
		)
		return c.JSON(http.StatusConflict, models.ErrorResponse(409,
			fmt.Sprintf("状态冲突/版本冲突：当前版本 v%d，您提交的版本 v%d 已过期，请刷新后重试", o.Version, req.Version)))
	}

	checkOverdue(&o)
	if o.IsOverdue {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"超期未处理：此单已超期"))
	}

	if o.CurrentHandler != models.RoleAuditor {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：当前处理角色为 ["+string(o.CurrentHandler)+"]，审核主管无权操作此单"))
	}

	validStatus := map[models.OrderStatus]bool{
		models.StatusAccepted:   true,
		models.StatusProcessing: true,
		models.StatusReturned:   true,
	}
	if !validStatus[o.Status] {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"状态冲突：当前状态 ["+string(o.Status)+"] 不允许办理操作"))
	}

	requiredEvidence := []string{"refund_application", "proof_of_purchase", "product_photo"}

	var newStatus models.OrderStatus
	var newHandler models.Role
	var actionName string

	switch req.Action {
	case "approve":
		if len(req.EvidenceFiles) == 0 {
			recordException(o.ID, models.ExMissingEvidence,
				"缺少必要证据",
				"核验通过需要提供证据材料，未提供任何证据",
			)
			return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
				"缺少必要证据：核验通过必须提供至少一项证据材料"))
		}
		missing := []string{}
		for _, ev := range requiredEvidence {
			found := false
			for _, provided := range req.EvidenceFiles {
				if provided == ev {
					found = true
					break
				}
			}
			if !found {
				missing = append(missing, ev)
			}
		}
		if len(missing) > 0 && len(req.EvidenceFiles) < 2 {
			recordException(o.ID, models.ExMissingEvidence,
				"证据不完整",
				fmt.Sprintf("核验证据不足，已提供: %v，建议补充: %v", req.EvidenceFiles, missing),
			)
		}
		newStatus = models.StatusPendingReview
		newHandler = models.RoleReviewer
		actionName = "核验通过"
	case "return":
		if req.ExceptionReason == "" && req.Remark == "" {
			return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
				"退回补正必须填写异常原因或备注说明"))
		}
		newStatus = models.StatusReturned
		newHandler = models.RoleRegistrar
		actionName = "退回补正"
		if req.ExceptionReason != "" {
			desc := "退回补正：资料缺失"
			if req.ExceptionReason == "missing_evidence" {
				desc = "退回补正：缺少必要证据材料"
			} else if req.ExceptionReason == "data_conflict" {
				desc = "退回补正：线上线下数据冲突"
			} else if req.ExceptionReason == "incomplete_info" {
				desc = "退回补正：登记信息不完整"
			} else if req.ExceptionReason == "amount_error" {
				desc = "退回补正：退款金额有误"
			}
			recordExceptionTx(tx, o.ID, models.ExMissingEvidence, desc,
				fmt.Sprintf("异常原因: %s, 备注: %s", req.ExceptionReason, req.Remark))
		}
	case "reject":
		newStatus = models.StatusRejected
		newHandler = models.RoleRegistrar
		actionName = "驳回申请"
	default:
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"无效的操作类型: "+req.Action))
	}

	now := time.Now()
	newVersion := o.Version + 1
	_, err = tx.Exec(`
		UPDATE after_sales_orders
		SET status = ?, current_handler = ?, version = ?, updated_at = ?, is_overdue = 0
		WHERE id = ?
	`, newStatus, newHandler, newVersion, now, id,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新失败"))
	}

	addProcessRecordTx(tx, o, actionName, o.Status, newStatus, user, requiredEvidence, req.EvidenceFiles, req.Remark, newVersion)

	addAuditNoteTx(tx, o.ID, models.AuditNoteComment,
		fmt.Sprintf("%s执行%s: %s", user.Name, actionName, req.Remark), user)

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	o.Status = newStatus
	o.CurrentHandler = newHandler
	o.Version = newVersion
	o.UpdatedAt = now

	return c.JSON(http.StatusOK, models.SuccessResponse(o))
}

func ReviewOrder(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}
	if user.Role != models.RoleReviewer && user.Role != models.RoleAdmin {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：只有直播电商团队复核负责人才能复核"))
	}

	id := c.Param("id")
	var req ReviewRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	var o models.AfterSalesOrder
	err = tx.QueryRow(`
		SELECT id, order_no, status, current_handler, version, is_overdue, deadline_at
		FROM after_sales_orders WHERE id = ?
	`, id).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "售后处理单不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, err.Error()))
	}

	if o.Version != req.Version {
		recordException(o.ID, models.ExStatusConflict,
			"版本冲突",
			fmt.Sprintf("复核提交版本 v%d 与当前版本 v%d 不一致", req.Version, o.Version),
		)
		return c.JSON(http.StatusConflict, models.ErrorResponse(409,
			fmt.Sprintf("状态冲突/版本冲突：当前版本 v%d，您提交的版本 v%d 已过期", o.Version, req.Version)))
	}

	if o.CurrentHandler != models.RoleReviewer {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：当前处理角色为 ["+string(o.CurrentHandler)+"]"))
	}

	if o.Status != models.StatusPendingReview && o.Status != models.StatusProcessing {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"状态冲突：当前状态 ["+string(o.Status)+"] 不允许复核操作"))
	}

	requiredEvidence := []string{"refund_application", "return_shipping"}

	var newStatus models.OrderStatus
	var newHandler models.Role
	var actionName string

	switch req.Action {
	case "pass":
		if len(req.EvidenceFiles) == 0 {
			recordException(o.ID, models.ExMissingEvidence,
				"复核缺少证据",
				"复核验收通过未验证证据材料",
			)
			return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
				"缺少必要证据：复核验收通过必须验证证据材料"))
		}
		newStatus = models.StatusReviewPassed
		newHandler = models.RoleReviewer
		actionName = "验收通过"
	case "return":
		newStatus = models.StatusAccepted
		newHandler = models.RoleAuditor
		actionName = "退回核验"
		recordExceptionTx(tx, o.ID, models.ExStatusConflict,
			"复核退回核验",
			fmt.Sprintf("复核环节退回核验环节重新核验，备注: %s", req.Remark))
	case "reject":
		newStatus = models.StatusRejected
		newHandler = models.RoleRegistrar
		actionName = "驳回申请"
	default:
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "无效的操作类型"))
	}

	now := time.Now()
	newVersion := o.Version + 1
	_, err = tx.Exec(`
		UPDATE after_sales_orders
		SET status = ?, current_handler = ?, version = ?, updated_at = ?
		WHERE id = ?
	`, newStatus, newHandler, newVersion, now, id,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新失败"))
	}

	addProcessRecordTx(tx, o, actionName, o.Status, newStatus, user, requiredEvidence, req.EvidenceFiles, req.Remark, newVersion)

	addAuditNoteTx(tx, o.ID, models.AuditNoteComment,
		fmt.Sprintf("%s执行复核%s: %s", user.Name, actionName, req.Remark), user)

	if newStatus == models.StatusReviewPassed {
		resolveExceptionsTx(tx, o.ID)
	}

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	o.Status = newStatus
	o.CurrentHandler = newHandler
	o.Version = newVersion
	o.UpdatedAt = now

	return c.JSON(http.StatusOK, models.SuccessResponse(o))
}

func CorrectOrder(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}
	if user.Role != models.RoleRegistrar && user.Role != models.RoleAdmin {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：只有售后处理登记员才能补正"))
	}

	id := c.Param("id")
	var req CorrectRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	var o models.AfterSalesOrder
	err = tx.QueryRow(`
		SELECT id, order_no, status, current_handler, version, is_overdue
		FROM after_sales_orders WHERE id = ?
	`, id).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "售后处理单不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, err.Error()))
	}

	if o.Version != req.Version {
		return c.JSON(http.StatusConflict, models.ErrorResponse(409,
			fmt.Sprintf("状态冲突/版本冲突：当前版本 v%d，您提交的版本 v%d 已过期", o.Version, req.Version)))
	}

	if o.Status != models.StatusReturned {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
			"状态冲突：只有退回补正状态才能执行补正操作"))
	}

	if o.CurrentHandler != models.RoleRegistrar {
		return c.JSON(http.StatusForbidden, models.ErrorResponse(403,
			"越权操作：当前处理角色不是登记员"))
	}

	now := time.Now()
	newVersion := o.Version + 1

	updates := req.Updates
	setClauses := []string{}
	args := []interface{}{}
	argIdx := 1

	allowedFields := map[string]bool{
		"product_name": true, "buyer_name": true, "refund_amount": true,
		"reason": true, "live_stream_id": true, "product_id": true, "buyer_id": true,
	}

	for field, val := range updates {
		if !allowedFields[field] {
			return c.JSON(http.StatusBadRequest, models.ErrorResponse(400,
				"不允许修改字段: "+field))
		}
		setClauses = append(setClauses, fmt.Sprintf("%s = $%d", field, argIdx))
		args = append(args, val)
		argIdx++
	}

	setClauses = append(setClauses, fmt.Sprintf("status = $%d", argIdx))
	args = append(args, models.StatusPendingAccept)
	argIdx++

	setClauses = append(setClauses, fmt.Sprintf("current_handler = $%d", argIdx))
	args = append(args, models.RoleAuditor)
	argIdx++

	setClauses = append(setClauses, fmt.Sprintf("version = $%d", argIdx))
	args = append(args, newVersion)
	argIdx++

	setClauses = append(setClauses, fmt.Sprintf("updated_at = $%d", argIdx))
	args = append(args, now)
	argIdx++

	args = append(args, id)

	query := fmt.Sprintf("UPDATE after_sales_orders SET %s WHERE id = $%d",
		strings.Join(setClauses, ", "), argIdx)

	_, err = tx.Exec(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新失败: "+err.Error()))
	}

	addProcessRecordTx(tx, o, "补正提交", models.StatusReturned, models.StatusPendingAccept, user, nil, nil, req.Remark, newVersion)

	note := fmt.Sprintf("补正内容: %s，备注: %s", toJSON(updates), req.Remark)
	addAuditNoteTx(tx, o.ID, models.AuditNoteCorrection, note, user)

	resolveExceptionsTx(tx, o.ID)

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"id": o.ID, "version": newVersion, "status": models.StatusPendingAccept,
	}))
}

func GetOrderStats(c echo.Context) error {
	stats := map[string]int{
		"total":          0,
		"pending_accept": 0,
		"accepted":       0,
		"review_passed":  0,
		"overdue":        0,
		"returned":       0,
	}

	rows, err := db.DB.Query("SELECT status, is_overdue FROM after_sales_orders")
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败"))
	}
	defer rows.Close()

	for rows.Next() {
		var status string
		var overdue int
		rows.Scan(&status, &overdue)
		stats["total"]++
		if overdue > 0 {
			stats["overdue"]++
		}
		switch status {
		case "pending_accept":
			stats["pending_accept"]++
		case "accepted", "processing":
			stats["accepted"]++
		case "review_passed", "archived":
			stats["review_passed"]++
		case "returned":
			stats["returned"]++
		}
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(stats))
}

func checkOverdue(o *models.AfterSalesOrder) {
	if !o.IsOverdue {
		if time.Now().After(o.DeadlineAt) {
			o.IsOverdue = true
			db.DB.Exec("UPDATE after_sales_orders SET is_overdue = 1 WHERE id = ?", o.ID)
			recordException(o.ID, models.ExOverdue,
				"售后处理单超期未处理",
				fmt.Sprintf("截止时间: %s，当前处理角色: %s",
					o.DeadlineAt.Format("2006-01-02 15:04:05"), o.CurrentHandler),
			)
		}
	}
}

func queryAttachments(orderID string) []models.Attachment {
	rows, err := db.DB.Query(`
		SELECT id, order_id, file_name, file_type, file_url, uploaded_by, uploaded_at
		FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC
	`, orderID)
	if err != nil {
		return []models.Attachment{}
	}
	defer rows.Close()

	var list []models.Attachment
	for rows.Next() {
		var a models.Attachment
		rows.Scan(&a.ID, &a.OrderID, &a.FileName, &a.FileType, &a.FileURL, &a.UploadedBy, &a.UploadedAt)
		list = append(list, a)
	}
	return list
}

func queryProcessRecords(orderID string) []models.ProcessRecord {
	rows, err := db.DB.Query(`
		SELECT id, order_id, action, from_status, to_status, operator_id, operator_name,
		 operator_role, evidence_required, evidence_provided, remark, version, created_at
		FROM process_records WHERE order_id = ? ORDER BY created_at DESC
	`, orderID)
	if err != nil {
		return []models.ProcessRecord{}
	}
	defer rows.Close()

	var list []models.ProcessRecord
	for rows.Next() {
		var r models.ProcessRecord
		var evReq, evProv sql.NullString
		rows.Scan(&r.ID, &r.OrderID, &r.Action, &r.FromStatus, &r.ToStatus,
			&r.OperatorID, &r.OperatorName, &r.OperatorRole,
			&evReq, &evProv, &r.Remark, &r.Version, &r.CreatedAt)
		if evReq.Valid {
			json.Unmarshal([]byte(evReq.String), &r.EvidenceRequired)
		}
		if evProv.Valid {
			json.Unmarshal([]byte(evProv.String), &r.EvidenceProvided)
		}
		list = append(list, r)
	}
	return list
}

func queryAuditNotes(orderID string) []models.AuditNote {
	rows, err := db.DB.Query(`
		SELECT id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at
		FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC
	`, orderID)
	if err != nil {
		return []models.AuditNote{}
	}
	defer rows.Close()

	var list []models.AuditNote
	for rows.Next() {
		var a models.AuditNote
		rows.Scan(&a.ID, &a.OrderID, &a.NoteType, &a.Content, &a.OperatorID, &a.OperatorName, &a.OperatorRole, &a.CreatedAt)
		list = append(list, a)
	}
	return list
}

func queryExceptionReasons(orderID string) []models.ExceptionReason {
	rows, err := db.DB.Query(`
		SELECT id, order_id, reason_code, description, detail, resolved, created_at, resolved_at
		FROM exception_reasons WHERE order_id = ? ORDER BY created_at DESC
	`, orderID)
	if err != nil {
		return []models.ExceptionReason{}
	}
	defer rows.Close()

	var list []models.ExceptionReason
	for rows.Next() {
		var e models.ExceptionReason
		var resolvedAt sql.NullTime
		rows.Scan(&e.ID, &e.OrderID, &e.ReasonCode, &e.Description, &e.Detail, &e.Resolved, &e.CreatedAt, &resolvedAt)
		if resolvedAt.Valid {
			e.ResolvedAt = &resolvedAt.Time
		}
		list = append(list, e)
	}
	return list
}

func addProcessRecordTx(tx *sql.Tx, o models.AfterSalesOrder, action string,
	from, to models.OrderStatus, user *models.User,
	required, provided []string, remark string, version int) {

	evReqJSON, _ := json.Marshal(required)
	evProvJSON, _ := json.Marshal(provided)

	_, _ = tx.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name,
		 operator_role, evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_"+uuid.New().String()[:8], o.ID, action, from, to,
		user.ID, user.Name, user.Role,
		string(evReqJSON), string(evProvJSON), remark, version, time.Now(),
	)
}

func addAuditNote(orderID string, noteType models.AuditNoteType, content string, user *models.User) {
	_, _ = db.DB.Exec(`
		INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, "an_"+uuid.New().String()[:8], orderID, noteType, content,
		user.ID, user.Name, user.Role, time.Now(),
	)
}

func addAuditNoteTx(tx *sql.Tx, orderID string, noteType models.AuditNoteType, content string, user *models.User) {
	_, _ = tx.Exec(`
		INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, "an_"+uuid.New().String()[:8], orderID, noteType, content,
		user.ID, user.Name, user.Role, time.Now(),
	)
}

func recordException(orderID string, code models.ExceptionReasonCode, desc, detail string) {
	var exists int
	db.DB.QueryRow("SELECT COUNT(*) FROM exception_reasons WHERE order_id = ? AND reason_code = ? AND resolved = 0",
		orderID, code).Scan(&exists)
	if exists > 0 {
		return
	}
	_, _ = db.DB.Exec(`
		INSERT INTO exception_reasons
		(id, order_id, reason_code, description, detail, resolved, created_at)
		VALUES (?, ?, ?, ?, ?, 0, ?)
	`, "e_"+uuid.New().String()[:8], orderID, code, desc, detail, time.Now(),
	)
}

func recordExceptionTx(tx *sql.Tx, orderID string, code models.ExceptionReasonCode, desc, detail string) {
	_, _ = tx.Exec(`
		INSERT INTO exception_reasons
		(id, order_id, reason_code, description, detail, resolved, created_at)
		VALUES (?, ?, ?, ?, ?, 0, ?)
	`, "e_"+uuid.New().String()[:8], orderID, code, desc, detail, time.Now(),
	)
}

func resolveExceptionsTx(tx *sql.Tx, orderID string) {
	_, _ = tx.Exec(`
		UPDATE exception_reasons SET resolved = 1, resolved_at = ? WHERE order_id = ? AND resolved = 0
	`, time.Now(), orderID,
	)
}

func toJSON(v interface{}) string {
	b, _ := json.Marshal(v)
	return string(b)
}
