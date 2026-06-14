package handlers

import (
	"net/http"
	"sort"
	"strconv"
	"time"
	"traceability-backend/middleware"
	"traceability-backend/models"
	"traceability-backend/utils"

	"github.com/gin-gonic/gin"
)

type batchResult struct {
	OrderID        uint   `json:"orderID"`
	OrderNo        string `json:"orderNo"`
	Success        bool   `json:"success"`
	Reason         string `json:"reason"`
	PreviousStatus string `json:"previousStatus,omitempty"`
	CurrentStatus  string `json:"currentStatus,omitempty"`
	EvidenceURL    string `json:"evidenceURL,omitempty"`
	ActionName     string `json:"actionName,omitempty"`
}

type auditTrailItem struct {
	ID        uint      `json:"id"`
	OrderID   uint      `json:"orderID"`
	Action    string    `json:"action"`
	Detail    string    `json:"detail"`
	UserName  string    `json:"userName"`
	UserRole  string    `json:"userRole"`
	CreatedAt time.Time `json:"createdAt"`
	Type      string    `json:"type"`
}

type warningItem struct {
	Order        models.TraceabilityOrder `json:"order"`
	RemainingDays int                      `json:"remainingDays"`
}

func BatchProcess(c *gin.Context) {
	db := getDB(c)
	userID, _, role, realName := middleware.GetCurrentUser(c)

	var req struct {
		OrderIDs     []int `json:"OrderIDs"`
		Versions     []int `json:"Versions"`
		Action       string `json:"Action"`
		Remark       string `json:"Remark"`
		EvidenceURL  string `json:"EvidenceURL"`
		ReturnReason string `json:"ReturnReason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	validActions := map[string]bool{
		"submit":       true,
		"audit_pass":   true,
		"audit_return": true,
		"review_pass":  true,
		"review_return": true,
		"push_overdue": true,
	}
	if !validActions[req.Action] {
		utils.Fail(c, http.StatusBadRequest, "无效的操作类型")
		return
	}

	actionRoleMap := map[string]string{
		"submit":        models.RoleRegistrant,
		"audit_pass":    models.RoleAuditor,
		"audit_return":  models.RoleAuditor,
		"review_pass":   models.RoleReviewer,
		"review_return": models.RoleReviewer,
		"push_overdue":  models.RoleReviewer,
	}
	if actionRoleMap[req.Action] != role {
		utils.Fail(c, http.StatusForbidden, "当前角色无权执行该操作")
		return
	}

	if (req.Action == "audit_return" || req.Action == "review_return") && req.ReturnReason == "" {
		utils.Fail(c, http.StatusBadRequest, "退回操作必须填写退回原因")
		return
	}
	if (req.Action == "audit_pass" || req.Action == "review_pass") && req.EvidenceURL == "" {
		utils.Fail(c, http.StatusBadRequest, "通过操作必须上传证据")
		return
	}

	if len(req.Versions) == 0 {
		utils.Fail(c, http.StatusBadRequest, "必须携带 Versions 版本号数组")
		return
	}
	if len(req.Versions) != len(req.OrderIDs) {
		utils.Fail(c, http.StatusBadRequest, "OrderIDs 与 Versions 长度不一致")
		return
	}

	idVersionMap := make(map[int]int, len(req.OrderIDs))
	for i, oid := range req.OrderIDs {
		idVersionMap[oid] = req.Versions[i]
	}

	actionNameMap := map[string]string{
		"submit":        "批量提交",
		"audit_pass":    "批量核验通过",
		"audit_return":  "批量核验退回",
		"review_pass":   "批量复核通过",
		"review_return": "批量复核退回",
		"push_overdue":  "批量推进逾期",
	}
	batchActionName := actionNameMap[req.Action]

	handlerName := realName

	results := make([]batchResult, 0, len(req.OrderIDs))

	for _, oid := range req.OrderIDs {
		result := batchResult{OrderID: uint(oid), Success: false}
		previousStatus := ""

		var order models.TraceabilityOrder
		if err := db.First(&order, oid).Error; err != nil {
			result.Reason = "订单不存在或已被删除"
			results = append(results, result)
			continue
		}
		result.OrderNo = order.OrderNo
		previousStatus = order.Status
		result.PreviousStatus = previousStatus
		result.CurrentStatus = previousStatus
		result.ActionName = batchActionName
		result.EvidenceURL = req.EvidenceURL

		version, ok := idVersionMap[oid]
		if !ok || version == 0 {
			result.Reason = "缺少对应版本号"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "操作拦截",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			results = append(results, result)
			continue
		}
		if version != order.Version {
			result.Reason = "版本冲突：单据已被他人修改，请刷新后重试"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason + "（传入版本=" + strconv.Itoa(version) + "，当前版本=" + strconv.Itoa(int(order.Version)) + "）",
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "版本冲突",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			if req.EvidenceURL != "" {
				db.Create(&models.Attachment{
					OrderID:      order.ID,
					FileName:     "批量操作拦截证据",
					FileURL:      req.EvidenceURL,
					Type:         "拦截证据",
					UploaderID:   uint(userID),
					UploaderName: handlerName,
					CreatedAt:    time.Now(),
				})
			}
			results = append(results, result)
			continue
		}

		if role == models.RoleRegistrant && int(order.RegistrantID) != userID {
			result.Reason = "越权：无权操作他人的追溯单"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "越权操作",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			if req.EvidenceURL != "" {
				db.Create(&models.Attachment{
					OrderID:      order.ID,
					FileName:     "批量操作拦截证据",
					FileURL:      req.EvidenceURL,
					Type:         "拦截证据",
					UploaderID:   uint(userID),
					UploaderName: handlerName,
					CreatedAt:    time.Now(),
				})
			}
			results = append(results, result)
			continue
		}

		if req.Action == "audit_pass" || req.Action == "audit_return" || req.Action == "review_pass" || req.Action == "review_return" {
			if order.CurrentHandlerID != 0 && int(order.CurrentHandlerID) != userID {
				result.Reason = "越权：当前处理人不是您，无法办理"
				db.Create(&models.ProcessRecord{
					OrderID:         order.ID,
					Action:          batchActionName,
					PreviousStatus:  previousStatus,
					CurrentStatus:   previousStatus,
					HandlerID:       uint(userID),
					HandlerName:     handlerName,
					HandlerRole:     role,
					Remark:          req.Remark,
					ReturnReason:    result.Reason,
					CreatedAt:       time.Now(),
				})
				db.Create(&models.AuditLog{
					OrderID:   order.ID,
					UserID:    uint(userID),
					UserName:  handlerName,
					Action:    batchActionName,
					Detail:    "操作拦截：" + result.Reason + "（当前处理人ID=" + strconv.Itoa(int(order.CurrentHandlerID)) + "）",
					IPAddress: c.ClientIP(),
					CreatedAt: time.Now(),
				})
				db.Create(&models.AbnormalRecord{
					OrderID:   order.ID,
					Type:      "越权操作",
					Reason:    result.Reason,
					CreatedAt: time.Now(),
				})
				if req.EvidenceURL != "" {
					db.Create(&models.Attachment{
						OrderID:      order.ID,
						FileName:     "批量操作拦截证据",
						FileURL:      req.EvidenceURL,
						Type:         "拦截证据",
						UploaderID:   uint(userID),
						UploaderName: handlerName,
						CreatedAt:    time.Now(),
					})
				}
				results = append(results, result)
				continue
			}
		}

		canOperate := false
		switch req.Action {
		case "submit":
			if order.Status == models.StatusDraft || order.Status == models.StatusReturned {
				canOperate = true
			}
		case "audit_pass", "audit_return":
			if (order.Status == models.StatusSubmitted || order.Status == models.StatusResubmitted) &&
				order.CurrentHandlerRole == models.RoleAuditor {
				canOperate = true
			}
		case "review_pass", "review_return":
			if (order.Status == models.StatusAuditedPass || order.Status == models.StatusRejected) &&
				(order.CurrentHandlerRole == models.RoleReviewer || order.CurrentHandlerRole == "") {
				canOperate = true
			}
		case "push_overdue":
			if order.Status != models.StatusArchived {
				canOperate = true
			}
		}
		if !canOperate {
			result.Reason = "状态冲突：当前状态【" + order.Status + "】不允许执行该操作"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "状态冲突",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			if req.EvidenceURL != "" {
				db.Create(&models.Attachment{
					OrderID:      order.ID,
					FileName:     "批量操作拦截证据",
					FileURL:      req.EvidenceURL,
					Type:         "拦截证据",
					UploaderID:   uint(userID),
					UploaderName: handlerName,
					CreatedAt:    time.Now(),
				})
			}
			results = append(results, result)
			continue
		}

		if req.Action == "submit" && order.EvidenceURL == "" && req.EvidenceURL == "" {
			result.Reason = "缺少登记证据材料"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "缺材料",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			results = append(results, result)
			continue
		}
		if req.Action == "audit_pass" && req.EvidenceURL == "" && order.EvidenceURL == "" {
			result.Reason = "缺少核验证据材料"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "缺材料",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			results = append(results, result)
			continue
		}
		if req.Action == "review_pass" && req.EvidenceURL == "" && order.EvidenceURL == "" {
			result.Reason = "缺少复核证据材料"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "缺材料",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			results = append(results, result)
			continue
		}
		if (req.Action == "audit_return" || req.Action == "review_return") && req.ReturnReason == "" {
			result.Reason = "退回原因不能为空"
			db.Create(&models.ProcessRecord{
				OrderID:         order.ID,
				Action:          batchActionName,
				PreviousStatus:  previousStatus,
				CurrentStatus:   previousStatus,
				HandlerID:       uint(userID),
				HandlerName:     handlerName,
				HandlerRole:     role,
				Remark:          req.Remark,
				ReturnReason:    result.Reason,
				CreatedAt:       time.Now(),
			})
			db.Create(&models.AuditLog{
				OrderID:   order.ID,
				UserID:    uint(userID),
				UserName:  handlerName,
				Action:    batchActionName,
				Detail:    "操作拦截：" + result.Reason,
				IPAddress: c.ClientIP(),
				CreatedAt: time.Now(),
			})
			db.Create(&models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      "退回异常",
				Reason:    result.Reason,
				CreatedAt: time.Now(),
			})
			results = append(results, result)
			continue
		}

		if handlerName == "" {
			switch role {
			case models.RoleRegistrant:
				handlerName = order.RegistrantName
			case models.RoleAuditor:
				handlerName = "审核主管"
			case models.RoleReviewer:
				handlerName = "复核负责人"
			}
		}

		var targetStatus string
		var actionName string
		var evidence string
		var returnReason string
		var abnormalType string
		var abnormalReason string

		switch req.Action {
		case "submit":
			if order.Status == models.StatusDraft {
				targetStatus = models.StatusSubmitted
			} else {
				targetStatus = models.StatusResubmitted
			}
			actionName = "提交"
			if previousStatus == models.StatusReturned {
				actionName = "重新提交"
			}
			evidence = order.EvidenceURL
			if req.EvidenceURL != "" {
				evidence = req.EvidenceURL
			}
		case "audit_pass":
			targetStatus = models.StatusAuditedPass
			actionName = "核验通过"
			evidence = req.EvidenceURL
		case "audit_return":
			targetStatus = models.StatusReturned
			actionName = "核验退回"
			returnReason = req.ReturnReason
			abnormalType = "退回补正"
			abnormalReason = req.ReturnReason
		case "review_pass":
			targetStatus = models.StatusArchived
			actionName = "复核通过并归档"
			evidence = req.EvidenceURL
		case "review_return":
			targetStatus = models.StatusRejected
			actionName = "复核退回"
			returnReason = req.ReturnReason
			abnormalType = "复核退回"
			abnormalReason = req.ReturnReason
		case "push_overdue":
			targetStatus = order.Status
			actionName = "推进逾期"
		}

		remark := req.Remark
		if returnReason != "" && remark == "" {
			remark = returnReason
		}

		tx := db.Begin()

		if (req.Action == "audit_pass" || req.Action == "audit_return" || req.Action == "review_pass" || req.Action == "review_return") && order.CurrentHandlerID == 0 {
			order.CurrentHandlerID = uint(userID)
			if err := tx.Save(&order).Error; err != nil {
				tx.Rollback()
				result.Reason = "绑定处理人失败: " + err.Error()
				results = append(results, result)
				continue
			}
		}

		order.Status = targetStatus
		order.Version++
		order.UpdatedAt = time.Now()
		if evidence != "" {
			order.EvidenceURL = evidence
		}
		if returnReason != "" {
			order.ReturnReason = returnReason
		}
		if req.Remark != "" {
			order.AuditRemark = req.Remark
		}
		if req.Action == "submit" && previousStatus == models.StatusReturned {
			order.ReturnReason = ""
			order.CorrectionReason = ""
		}

		switch req.Action {
		case "submit":
			order.CurrentHandlerRole = models.RoleAuditor
			order.CurrentHandlerID = 0
		case "audit_pass":
			order.CurrentHandlerRole = models.RoleReviewer
			order.CurrentHandlerID = 0
		case "audit_return":
			order.CurrentHandlerRole = models.RoleRegistrant
			order.CurrentHandlerID = order.RegistrantID
		case "review_pass":
			order.CurrentHandlerRole = ""
			order.CurrentHandlerID = 0
		case "review_return":
			order.CurrentHandlerRole = models.RoleAuditor
			order.CurrentHandlerID = 0
		}

		if err := tx.Save(&order).Error; err != nil {
			tx.Rollback()
			result.Reason = "更新订单失败: " + err.Error()
			results = append(results, result)
			continue
		}

		processRecord := models.ProcessRecord{
			OrderID:        order.ID,
			HandlerID:      uint(userID),
			HandlerName:    handlerName,
			HandlerRole:    role,
			Action:         actionName,
			Remark:         remark,
			EvidenceURL:    evidence,
			PreviousStatus: previousStatus,
			CurrentStatus:  targetStatus,
			CreatedAt:      time.Now(),
		}
		if err := tx.Create(&processRecord).Error; err != nil {
			tx.Rollback()
			result.Reason = "创建流程记录失败: " + err.Error()
			results = append(results, result)
			continue
		}

		if evidence != "" {
			var attachmentType string
			var attachmentFileName string
			switch req.Action {
			case "submit":
				attachmentType = "提交"
				attachmentFileName = "提交证据"
			case "audit_pass":
				attachmentType = "核验"
				attachmentFileName = "核验证据"
			case "audit_return":
				attachmentType = "核验"
				attachmentFileName = "核验退回说明"
			case "review_pass":
				attachmentType = "复核"
				attachmentFileName = "复核证据"
			case "review_return":
				attachmentType = "复核"
				attachmentFileName = "复核退回说明"
			}
			if attachmentType != "" {
				attachment := models.Attachment{
					OrderID:      order.ID,
					FileName:     attachmentFileName,
					FileURL:      evidence,
					UploaderID:   uint(userID),
					UploaderName: handlerName,
					Type:         attachmentType,
					CreatedAt:    time.Now(),
				}
				if err := tx.Create(&attachment).Error; err != nil {
					tx.Rollback()
					result.Reason = "创建附件失败: " + err.Error()
					results = append(results, result)
					continue
				}
			}
		}

		detail := remark
		if returnReason != "" {
			detail = "退回原因: " + returnReason
			if remark != "" {
				detail += "; " + remark
			}
		}
		auditLog := models.AuditLog{
			OrderID:   order.ID,
			UserID:    uint(userID),
			UserName:  handlerName,
			Action:    actionName,
			Detail:    detail,
			IPAddress: c.ClientIP(),
			CreatedAt: time.Now(),
		}
		if err := tx.Create(&auditLog).Error; err != nil {
			tx.Rollback()
			result.Reason = "创建审计日志失败: " + err.Error()
			results = append(results, result)
			continue
		}

		if abnormalType != "" {
			abnormalRecord := models.AbnormalRecord{
				OrderID:   order.ID,
				Type:      abnormalType,
				Reason:    abnormalReason,
				CreatedAt: time.Now(),
			}
			if err := tx.Create(&abnormalRecord).Error; err != nil {
				tx.Rollback()
				result.Reason = "创建异常记录失败: " + err.Error()
				results = append(results, result)
				continue
			}
		}

		tx.Commit()
		result.Success = true
		result.Reason = "操作成功"
		result.CurrentStatus = targetStatus
		result.EvidenceURL = evidence
		result.ActionName = actionName
		results = append(results, result)
	}

	utils.Success(c, results)
}

func WarningQueue(c *gin.Context) {
	db := getDB(c)
	userID, _, role, _ := middleware.GetCurrentUser(c)

	var orders []models.TraceabilityOrder
	query := db.Model(&models.TraceabilityOrder{}).Where("status != ?", models.StatusArchived)

	switch role {
	case models.RoleRegistrant:
		query = query.Where("registrant_id = ?", userID)
	case models.RoleAuditor:
		query = query.Where("current_handler_id = ? OR current_handler_role = ?",
			userID, models.RoleAuditor)
	case models.RoleReviewer:
	default:
		query = query.Where("current_handler_id = ? OR registrant_id = ?", userID, userID)
	}

	query.Find(&orders)

	now := time.Now()
	normal := make([]warningItem, 0)
	nearDue := make([]warningItem, 0)
	overdue := make([]warningItem, 0)

	for _, order := range orders {
		due := order.DueDate
		if due.IsZero() {
			continue
		}
		diff := due.Sub(now)
		remainingDays := int(diff.Hours() / 24)
		if diff < 0 {
			if remainingDays == 0 {
				remainingDays = -1
			}
			overdue = append(overdue, warningItem{Order: order, RemainingDays: remainingDays})
		} else if remainingDays <= 3 {
			nearDue = append(nearDue, warningItem{Order: order, RemainingDays: remainingDays})
		} else {
			normal = append(normal, warningItem{Order: order, RemainingDays: remainingDays})
		}
	}

	utils.Success(c, gin.H{
		"normal":   normal,
		"nearDue":  nearDue,
		"overdue":  overdue,
	})
}

func GetAuditLogs(c *gin.Context) {
	db := getDB(c)

	orderIDStr := c.Query("orderID")
	orderID, err := strconv.Atoi(orderIDStr)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "50"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 50
	}

	var processRecords []models.ProcessRecord
	db.Where("order_id = ?", orderID).Find(&processRecords)

	var auditLogs []models.AuditLog
	db.Where("order_id = ?", orderID).Find(&auditLogs)

	items := make([]auditTrailItem, 0, len(processRecords)+len(auditLogs))

	for _, pr := range processRecords {
		items = append(items, auditTrailItem{
			ID:        pr.ID,
			OrderID:   pr.OrderID,
			Action:    pr.Action,
			Detail:    pr.Remark,
			UserName:  pr.HandlerName,
			UserRole:  pr.HandlerRole,
			CreatedAt: pr.CreatedAt,
			Type:      "process",
		})
	}

	for _, al := range auditLogs {
		items = append(items, auditTrailItem{
			ID:        al.ID,
			OrderID:   al.OrderID,
			Action:    al.Action,
			Detail:    al.Detail,
			UserName:  al.UserName,
			UserRole:  "",
			CreatedAt: al.CreatedAt,
			Type:      "audit",
		})
	}

	sort.Slice(items, func(i, j int) bool {
		return items[i].CreatedAt.After(items[j].CreatedAt)
	})

	total := len(items)
	start := (page - 1) * pageSize
	end := start + pageSize
	if start > total {
		start = total
	}
	if end > total {
		end = total
	}

	pagedItems := items[start:end]

	utils.Success(c, gin.H{
		"list":     pagedItems,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

func GetProcessRecords(c *gin.Context) {
	db := getDB(c)

	orderIDStr := c.Query("orderID")
	orderID, err := strconv.Atoi(orderIDStr)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var records []models.ProcessRecord
	db.Where("order_id = ?", orderID).Order("created_at DESC").Find(&records)

	utils.Success(c, records)
}

func GetAbnormalRecords(c *gin.Context) {
	db := getDB(c)

	orderIDStr := c.Query("orderID")
	orderID, err := strconv.Atoi(orderIDStr)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var records []models.AbnormalRecord
	db.Where("order_id = ?", orderID).Order("created_at DESC").Find(&records)

	utils.Success(c, records)
}

func Statistics(c *gin.Context) {
	db := getDB(c)
	userID, _, role, _ := middleware.GetCurrentUser(c)

	statuses := []string{
		models.StatusDraft,
		models.StatusSubmitted,
		models.StatusReturned,
		models.StatusResubmitted,
		models.StatusAuditedPass,
		models.StatusAuditedFail,
		models.StatusReviewed,
		models.StatusRejected,
		models.StatusArchived,
	}

	statusCounts := make(map[string]int64)
	for _, s := range statuses {
		var cnt int64
		q := db.Model(&models.TraceabilityOrder{}).Where("status = ?", s)
		if role == models.RoleRegistrant {
			q = q.Where("registrant_id = ?", userID)
		}
		q.Count(&cnt)
		statusCounts[s] = cnt
	}

	now := time.Now()
	todayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	todayEnd := todayStart.AddDate(0, 0, 1)

	var todayCount int64
	qToday := db.Model(&models.ProcessRecord{}).Where("created_at >= ? AND created_at < ?", todayStart, todayEnd)
	if role == models.RoleRegistrant {
		qToday = qToday.Where("handler_id = ?", userID)
	}
	qToday.Count(&todayCount)

	weekday := int(now.Weekday())
	if weekday == 0 {
		weekday = 7
	}
	weekStart := todayStart.AddDate(0, 0, -(weekday - 1))

	var weekCount int64
	qWeek := db.Model(&models.ProcessRecord{}).Where("created_at >= ? AND created_at < ?", weekStart, todayEnd)
	if role == models.RoleRegistrant {
		qWeek = qWeek.Where("handler_id = ?", userID)
	}
	qWeek.Count(&weekCount)

	var registrantTodo int64
	db.Model(&models.TraceabilityOrder{}).
		Where("status IN ? AND registrant_id = ?", []string{models.StatusDraft, models.StatusReturned}, userID).
		Count(&registrantTodo)

	var auditorTodo int64
	qAuditor := db.Model(&models.TraceabilityOrder{}).
		Where("status IN ?", []string{models.StatusSubmitted, models.StatusResubmitted})
	if role == models.RoleAuditor {
		qAuditor = qAuditor.Where("current_handler_role = ?", models.RoleAuditor)
	}
	qAuditor.Count(&auditorTodo)

	var reviewerTodo int64
	qReviewer := db.Model(&models.TraceabilityOrder{}).
		Where("status IN ?", []string{models.StatusAuditedPass, models.StatusRejected})
	if role == models.RoleReviewer {
		qReviewer = qReviewer.Where("current_handler_role = ? OR current_handler_role = ?", models.RoleReviewer, "")
	}
	qReviewer.Count(&reviewerTodo)

	utils.Success(c, gin.H{
		"statusCounts": statusCounts,
		"todayCount":   todayCount,
		"weekCount":    weekCount,
		"todoCounts": gin.H{
			"registrant": registrantTodo,
			"auditor":    auditorTodo,
			"reviewer":   reviewerTodo,
		},
	})
}
