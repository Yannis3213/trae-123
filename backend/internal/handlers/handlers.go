package handlers

import (
	"fsc-backend/internal/models"
	"fsc-backend/pkg/database"
	"net/http"
	"strconv"
	"time"

	"fsc-backend/internal/middleware"

	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

const (
	SystemName = "财务共享中心-批量导入后校验付款申请单系统"
	SystemCode = "fsc_payment_verify"
)

var RoleDefaultStatus = map[string]string{
	string(models.RoleReimbursementStaff): string(models.StatusPendingAssignment),
	string(models.RoleCostAccountant):     string(models.StatusTransferred),
	string(models.RoleFinanceManager):     string(models.StatusRevisited),
}

var RoleDescription = map[string]string{
	string(models.RoleReimbursementStaff): "报销专员 - 初始队列",
	string(models.RoleCostAccountant):     "费用会计 - 中段处理",
	string(models.RoleFinanceManager):     "财务经理 - 最终复核",
}

func GetSystemInfo(c echo.Context) error {
	return c.JSON(http.StatusOK, map[string]interface{}{
		"system_name":        SystemName,
		"system_code":        SystemCode,
		"role_default_status": RoleDefaultStatus,
		"role_description":    RoleDescription,
		"statuses": map[string]string{
			string(models.StatusPendingAssignment): "待分派",
			string(models.StatusTransferred):       "已转办",
			string(models.StatusRevisited):         "已回访",
		},
	})
}

func Login(c echo.Context) error {
	var req LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var user models.User
	if err := database.DB.Where("username = ?", req.Username).First(&user).Error; err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	token, err := middleware.GenerateToken(&user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "生成令牌失败"})
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"token": token,
		"user": map[string]interface{}{
			"id":   user.ID,
			"name": user.Name,
			"role": user.Role,
		},
	})
}

type PaymentListQuery struct {
	Status  string `query:"status"`
	Keyword string `query:"keyword"`
	Page    int    `query:"page"`
	Size    int    `query:"size"`
}

func GetPayments(c echo.Context) error {
	_, _, role := middleware.GetUserFromContext(c)

	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	pageStr := c.QueryParam("page")
	if pageStr == "" { pageStr = "1" }
	sizeStr := c.QueryParam("size")
	if sizeStr == "" { sizeStr = "10" }
	page, _ := strconv.Atoi(pageStr)
	size, _ := strconv.Atoi(sizeStr)
	if page < 1 {
		page = 1
	}
	if size < 1 {
		size = 10
	}

	var query models.PaymentApplication
	_ = c.Bind(&query)

	db := database.DB.Model(&models.PaymentApplication{}).Preload("Assignee")

	switch role {
	case models.RoleReimbursementStaff:
	case models.RoleCostAccountant:
		db = db.Where("assigned_to IS NULL OR status IN ?", []models.PaymentStatus{models.StatusTransferred})
	case models.RoleFinanceManager:
		db = db.Where("status = ?", models.StatusRevisited)
	}

	if status != "" {
		db = db.Where("status = ?", status)
	}

	if keyword != "" {
		db = db.Where("application_no LIKE ? OR applicant_name LIKE ? OR contract_no LIKE ? OR payee_name LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	var total int64
	db.Count(&total)

	var payments []models.PaymentApplication
	offset := (page - 1) * size
	db.Order("created_at DESC").Offset(offset).Limit(size).Find(&payments)

	var pendingCount, transferredCount, revisitedCount int64
	var overdueCount, needRectifyCount, conflictCount, evidenceCount, importFailedCount int64
	countDB := func() *gorm.DB {
		b := database.DB.Session(&gorm.Session{NewDB: true}).Model(&models.PaymentApplication{})
		switch role {
		case models.RoleCostAccountant:
			b = b.Where("assigned_to IS NULL OR status IN ?", []models.PaymentStatus{models.StatusTransferred})
		case models.RoleFinanceManager:
			b = b.Where("status = ?", models.StatusRevisited)
		}
		if status != "" {
			b = b.Where("status = ?", status)
		}
		if keyword != "" {
			b = b.Where("application_no LIKE ? OR applicant_name LIKE ? OR contract_no LIKE ? OR payee_name LIKE ?",
				"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
		}
		return b
	}
	countDB().Where("status = ?", models.StatusPendingAssignment).Count(&pendingCount)
	countDB().Where("status = ?", models.StatusTransferred).Count(&transferredCount)
	countDB().Where("status = ?", models.StatusRevisited).Count(&revisitedCount)
	countDB().Where("is_overdue = ?", true).Count(&overdueCount)
	countDB().Where("need_rectify = ?", true).Count(&needRectifyCount)
	countDB().Where("has_version_conflict = ?", true).Count(&conflictCount)
	countDB().Where("evidence_missing = ?", true).Count(&evidenceCount)
	countDB().Where("failed_reason IS NOT NULL AND failed_reason != ''").Count(&importFailedCount)

	var abnormalTotal int64
	countDB().Where(
		"is_overdue = ? OR need_rectify = ? OR has_version_conflict = ? OR evidence_missing = ? OR (failed_reason IS NOT NULL AND failed_reason != '')",
		true, true, true, true,
	).Count(&abnormalTotal)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"list":  payments,
		"total": total,
		"page":  page,
		"size":  size,
		"statistics": map[string]int64{
			"pending_assignment": pendingCount,
			"transferred":        transferredCount,
			"revisited":          revisitedCount,
		},
		"abnormal": map[string]int64{
			"total":            abnormalTotal,
			"overdue":          overdueCount,
			"need_rectify":     needRectifyCount,
			"version_conflict": conflictCount,
			"evidence_missing": evidenceCount,
			"import_failed":    importFailedCount,
		},
	})
}

func GetPaymentDetail(c echo.Context) error {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "ID参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.Preload("Assignee").Preload("Attachments").
		Preload("AuditTrails", func(db *gorm.DB) *gorm.DB {
			return db.Order("created_at DESC")
		}).First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	return c.JSON(http.StatusOK, payment)
}

type AssignRequest struct {
	AssignedTo uint   `json:"assigned_to"`
	Remark     string `json:"remark"`
}

func AssignPayment(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req AssignRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	fromStatus := payment.Status
	payment.AssignedTo = &req.AssignedTo
	payment.Status = models.StatusTransferred
	database.DB.Save(&payment)

	var assignee models.User
	database.DB.First(&assignee, req.AssignedTo)

	trail := models.AuditTrail{
		PaymentID:    payment.ID,
		Action:       models.ActionAssign,
		Stage:        payment.CurrentStage,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusTransferred,
		OperatorID:   userID,
		OperatorName: username,
		Remark:       req.Remark,
	}
	if trail.Remark == "" {
		trail.Remark = "分派给 " + assignee.Name + " 处理"
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]string{"message": "分派成功"})
}

type TransferRequest struct {
	Remark string `json:"remark"`
}

func TransferPayment(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req TransferRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	fromStatus := payment.Status
	fromStage := payment.CurrentStage

	var nextStage models.ProcessStage
	var nextStatus models.PaymentStatus

	switch payment.CurrentStage {
	case models.StagePaymentApplication:
		nextStage = models.StageContractMatching
		nextStatus = models.StatusTransferred
	case models.StageContractMatching:
		nextStage = models.StageBankWriteBack
		nextStatus = models.StatusRevisited
	default:
		nextStage = payment.CurrentStage
		nextStatus = models.StatusRevisited
	}

	payment.CurrentStage = nextStage
	payment.Status = nextStatus
	database.DB.Save(&payment)

	stageNames := map[models.ProcessStage]string{
		models.StagePaymentApplication: "付款申请",
		models.StageContractMatching:   "合同匹配",
		models.StageBankWriteBack:      "银企回写",
	}

	trail := models.AuditTrail{
		PaymentID:    payment.ID,
		Action:       models.ActionTransfer,
		Stage:        fromStage,
		FromStatus:   fromStatus,
		ToStatus:     nextStatus,
		OperatorID:   userID,
		OperatorName: username,
		Remark:       req.Remark,
	}
	if trail.Remark == "" {
		trail.Remark = "办理完成，转入" + stageNames[nextStage] + "阶段"
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]string{"message": "转办成功"})
}

type AttachmentFile struct {
	FileName   string `json:"file_name"`
	FileType   string `json:"file_type"`
	FileSize   int64  `json:"file_size"`
	FileURL    string `json:"file_url"`
	IsEvidence bool   `json:"is_evidence"`
}

type RectifyRequest struct {
	RectifyContent string           `json:"rectify_content"`
	Remark         string           `json:"remark"`
	FixedItems     []string         `json:"fixed_items"`
	Attachments    []AttachmentFile `json:"attachments"`
}

func ReturnForRectify(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req RectifyRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	payment.NeedRectify = true
	payment.RectifyReason = req.Remark
	database.DB.Save(&payment)

	trail := models.AuditTrail{
		PaymentID:      payment.ID,
		Action:         models.ActionReturn,
		Stage:          payment.CurrentStage,
		FromStatus:     payment.Status,
		ToStatus:       payment.Status,
		OperatorID:     userID,
		OperatorName:   username,
		Remark:         req.Remark,
		RectifyContent: req.RectifyContent,
	}
	if trail.Remark == "" {
		trail.Remark = "退回补正"
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]string{"message": "已退回补正"})
}

func SubmitRectify(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req RectifyRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	fromStatus := payment.Status
	fixedSet := make(map[string]bool)
	for _, it := range req.FixedItems {
		fixedSet[it] = true
	}
	changedItems := make([]string, 0, 4)

	if fixedSet["rectify"] && payment.NeedRectify {
		payment.NeedRectify = false
		payment.RectifyReason = ""
		changedItems = append(changedItems, "退回补正项")
	}
	if fixedSet["evidence"] && payment.EvidenceMissing {
		payment.EvidenceMissing = false
		payment.EvidenceMissingDesc = ""
		changedItems = append(changedItems, "证据缺失项")
	}
	importResultSynced := false
	if fixedSet["failed"] && payment.FailedReason != "" {
		payment.FailedReason = ""
		changedItems = append(changedItems, "导入异常项")

		if payment.ImportBatchID != nil && payment.ApplicationNo != "" {
			var importResult models.ImportResult
			err := database.DB.Where("batch_id = ? AND application_no = ?", *payment.ImportBatchID, payment.ApplicationNo).First(&importResult).Error
			if err == nil && importResult.Status == models.ImportFailed {
				importResult.Status = models.ImportSuccess
				importResult.FailedReason = ""
				database.DB.Save(&importResult)
				importResultSynced = true

				var batch models.ImportBatch
				if err := database.DB.First(&batch, *payment.ImportBatchID).Error; err == nil {
					if batch.FailedCount > 0 {
						batch.FailedCount--
					}
					batch.SuccessCount++
					if batch.FailedCount == 0 {
						batch.Status = models.ImportSuccess
					} else {
						batch.Status = models.ImportPartial
					}
					database.DB.Save(&batch)
				}
			}
		}
	}

	if len(changedItems) == 0 && len(req.Attachments) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请至少勾选一项已补正的内容或上传补正附件"})
	}

	database.DB.Save(&payment)

	attachedCount := 0
	for _, af := range req.Attachments {
		if af.FileName == "" {
			continue
		}
		att := models.Attachment{
			PaymentID:  payment.ID,
			FileName:   af.FileName,
			FileType:   af.FileType,
			FileSize:   af.FileSize,
			FileURL:    af.FileURL,
			IsEvidence: af.IsEvidence,
			UploadedBy: userID,
			CreatedAt:  time.Now(),
		}
		if !att.IsEvidence {
			att.IsEvidence = true
		}
		database.DB.Create(&att)
		attachedCount++
	}

	changeSummary := ""
	if len(changedItems) > 0 {
		changeSummary = "已清理标记："
		for i, ci := range changedItems {
			if i > 0 {
				changeSummary += "、"
			}
			changeSummary += ci
		}
	}
	if importResultSynced {
		if changeSummary != "" {
			changeSummary += "；"
		}
		changeSummary += "导入结果已同步为成功"
	}
	if attachedCount > 0 {
		if changeSummary != "" {
			changeSummary += "；"
		}
		changeSummary += "已上传补正附件 " + strconv.Itoa(attachedCount) + " 份"
	}

	trailRemark := req.Remark
	if trailRemark == "" {
		trailRemark = changeSummary
	} else if changeSummary != "" {
		trailRemark = trailRemark + "（" + changeSummary + "）"
	}

	trailRectify := req.RectifyContent
	if attachedCount > 0 {
		attNames := ""
		for i, af := range req.Attachments {
			if i >= 3 {
				attNames += "等"
				break
			}
			if i > 0 {
				attNames += "、"
			}
			attNames += af.FileName
		}
		if attNames != "" {
			extra := "补正附件：" + attNames
			if trailRectify == "" {
				trailRectify = extra
			} else {
				trailRectify = trailRectify + "\n" + extra
			}
		}
	}

	trail := models.AuditTrail{
		PaymentID:      payment.ID,
		Action:         models.ActionRectify,
		Stage:          payment.CurrentStage,
		FromStatus:     fromStatus,
		ToStatus:       payment.Status,
		OperatorID:     userID,
		OperatorName:   username,
		Remark:         trailRemark,
		RectifyContent: trailRectify,
	}
	if trail.Remark == "" {
		trail.Remark = "补正完成，提交重新审核"
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"message":              "补正提交成功",
		"cleared_markers":      changedItems,
		"attached_count":       attachedCount,
		"import_result_synced": importResultSynced,
	})
}

type ReviewRequest struct {
	Remark  string `json:"remark"`
	Pass    bool   `json:"pass"`
}

func ReviewPayment(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req ReviewRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	fromStatus := payment.Status

	trailRemark := req.Remark
	if req.Pass {
		if trailRemark == "" {
			trailRemark = "复核通过，可安排付款"
		}
	} else {
		payment.Status = models.StatusTransferred
		payment.NeedRectify = true
		payment.RectifyReason = req.Remark
		if trailRemark == "" {
			trailRemark = "复核不通过，退回补正"
		}
	}
	database.DB.Save(&payment)

	trail := models.AuditTrail{
		PaymentID:    payment.ID,
		Action:       models.ActionReview,
		Stage:        payment.CurrentStage,
		FromStatus:   fromStatus,
		ToStatus:     payment.Status,
		OperatorID:   userID,
		OperatorName: username,
		Remark:       trailRemark,
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]string{"message": "复核完成"})
}

type ResolveConflictRequest struct {
	SelectedVersion string `json:"selected_version"`
	Remark          string `json:"remark"`
	ForcePush       bool   `json:"force_push"`
}

func ResolveVersionConflict(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)
	userID, username, _ := middleware.GetUserFromContext(c)

	var req ResolveConflictRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}
	if req.SelectedVersion == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请选择要保留的版本"})
	}

	var payment models.PaymentApplication
	if err := database.DB.First(&payment, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "付款申请单不存在"})
	}

	fromStatus := payment.Status
	fromStage := payment.CurrentStage
	fromConflictMsg := payment.VersionConflictMessage

	nextStage := fromStage
	nextStatus := fromStatus
	stageAdvanced := false

	switch fromStage {
	case models.StagePaymentApplication:
		nextStage = models.StageContractMatching
		nextStatus = models.StatusTransferred
		stageAdvanced = true
	case models.StageContractMatching:
		nextStage = models.StageBankWriteBack
		nextStatus = models.StatusRevisited
		stageAdvanced = true
	case models.StageBankWriteBack:
		nextStatus = models.StatusRevisited
	}

	payment.HasVersionConflict = false
	payment.VersionConflictMessage = ""
	payment.CurrentStage = nextStage
	payment.Status = nextStatus
	database.DB.Save(&payment)

	stageNames := map[models.ProcessStage]string{
		models.StagePaymentApplication: "付款申请",
		models.StageContractMatching:   "合同匹配",
		models.StageBankWriteBack:      "银企回写",
	}

	advanceMsg := ""
	if stageAdvanced {
		advanceMsg = "；阶段推进：" + stageNames[fromStage] + " → " + stageNames[nextStage] +
			"，状态：" + string(fromStatus) + " → " + string(nextStatus)
	}

	trailRemark := req.Remark
	if trailRemark == "" {
		trailRemark = "版本冲突已解决，选定版本 " + req.SelectedVersion + advanceMsg
	} else {
		trailRemark = trailRemark + "（选定版本 " + req.SelectedVersion + advanceMsg + "）"
	}

	stageDetail := "冲突描述：" + fromConflictMsg +
		"\n选定版本：" + req.SelectedVersion
	if stageAdvanced {
		stageDetail += "\n阶段推进：" + stageNames[fromStage] + " → " + stageNames[nextStage]
	}

	trail := models.AuditTrail{
		PaymentID:      payment.ID,
		Action:         models.ActionProcess,
		Stage:          fromStage,
		FromStatus:     fromStatus,
		ToStatus:       nextStatus,
		OperatorID:     userID,
		OperatorName:   username,
		Remark:         trailRemark,
		RectifyContent: stageDetail,
	}
	database.DB.Create(&trail)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"message":         "版本冲突已解决，流程继续推进",
		"selected_version": req.SelectedVersion,
		"advanced_stage":  stageAdvanced,
		"from_stage":      fromStage,
		"to_stage":        nextStage,
		"from_status":     fromStatus,
		"to_status":       nextStatus,
	})
}

func GetUsers(c echo.Context) error {
	role := c.QueryParam("role")
	db := database.DB.Model(&models.User{})
	if role != "" {
		db = db.Where("role = ?", role)
	}
	var users []models.User
	db.Find(&users)
	return c.JSON(http.StatusOK, users)
}

func GetImportBatches(c echo.Context) error {
	pageStr := c.QueryParam("page")
	if pageStr == "" { pageStr = "1" }
	sizeStr := c.QueryParam("size")
	if sizeStr == "" { sizeStr = "10" }
	page, _ := strconv.Atoi(pageStr)
	size, _ := strconv.Atoi(sizeStr)

	var total int64
	database.DB.Model(&models.ImportBatch{}).Count(&total)

	var batches []models.ImportBatch
	offset := (page - 1) * size
	database.DB.Order("created_at DESC").Offset(offset).Limit(size).Find(&batches)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"list":  batches,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

func GetImportBatchDetail(c echo.Context) error {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 32)

	var batch models.ImportBatch
	if err := database.DB.Preload("Results").Preload("Results.Payment").
		Preload("Results.Payment.Attachments").
		Preload("Results.Payment.AuditTrails", func(db *gorm.DB) *gorm.DB {
			return db.Order("created_at DESC").Limit(5)
		}).
		First(&batch, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "批次不存在"})
	}

	return c.JSON(http.StatusOK, batch)
}

func MockBatchImport(c echo.Context) error {
	userID, username, _ := middleware.GetUserFromContext(c)

	now := time.Now()
	batchNo := "BATCH" + now.Format("20060102150405")

	samplePayments := []struct {
		app string
		amt float64
		ok  bool
		rsn string
	}{
		{"PAY-" + now.Format("20060102") + "-A01", 56000.00, true, ""},
		{"PAY-" + now.Format("20060102") + "-A02", 128000.00, true, ""},
		{"PAY-" + now.Format("20060102") + "-A03", 89000.00, false, "付款金额超过合同剩余额度"},
		{"PAY-" + now.Format("20060102") + "-A04", 245000.00, true, ""},
		{"PAY-" + now.Format("20060102") + "-A05", 32000.00, false, "收款账户格式校验失败"},
	}

	batch := models.ImportBatch{
		BatchNo:        batchNo,
		FileName:       "付款申请单_模拟导入_" + now.Format("20060102_1504") + ".xlsx",
		TotalCount:     len(samplePayments),
		SuccessCount:   3,
		FailedCount:    2,
		Status:         models.ImportPartial,
		ImportedBy:     userID,
		ImportedByName: username,
		ImportedAt:     now,
	}
	database.DB.Create(&batch)

	future := now.AddDate(0, 0, 10)
	for idx, sp := range samplePayments {
		applicationNo := sp.app
		if sp.ok {
			payment := models.PaymentApplication{
				ApplicationNo:       applicationNo,
				ApplicantName:       "模拟申请人" + string(rune(65+idx)),
				ApplicantDepartment: "模拟部门",
				PaymentAmount:       sp.amt,
				PaymentReason:       "模拟付款事由",
				ContractNo:          "HT-SIM-" + now.Format("20060102"),
				ContractName:        "模拟采购合同",
				BankAccount:         "6222021234567890" + string(rune(48+idx)) + string(rune(48+idx+1)),
				BankName:            "中国工商银行模拟分行",
				PayeeName:           "模拟收款单位" + string(rune(65+idx)),
				Status:              models.StatusPendingAssignment,
				CurrentStage:        models.StagePaymentApplication,
				CreatedBy:           userID,
				ImportBatchID:       &batch.ID,
				ExpectedDate:        &future,
			}
			database.DB.Create(&payment)

			result := models.ImportResult{
				BatchID:       batch.ID,
				RowIndex:      idx + 1,
				ApplicationNo: applicationNo,
				Status:        models.ImportSuccess,
				PaymentID:     &payment.ID,
			}
			database.DB.Create(&result)
		} else {
			payment := models.PaymentApplication{
				ApplicationNo:       applicationNo,
				ApplicantName:       "模拟申请人" + string(rune(65+idx)),
				ApplicantDepartment: "模拟部门",
				PaymentAmount:       sp.amt,
				PaymentReason:       "模拟付款事由",
				Status:              models.StatusPendingAssignment,
				CurrentStage:        models.StagePaymentApplication,
				FailedReason:        sp.rsn,
				CreatedBy:           userID,
				ImportBatchID:       &batch.ID,
				ExpectedDate:        &future,
			}
			database.DB.Create(&payment)

			result := models.ImportResult{
				BatchID:       batch.ID,
				RowIndex:      idx + 1,
				ApplicationNo: applicationNo,
				Status:        models.ImportFailed,
				FailedReason:  sp.rsn,
				PaymentID:     &payment.ID,
			}
			database.DB.Create(&result)
		}
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"message":   "模拟批量导入完成",
		"batch_id":  batch.ID,
		"batch_no":  batchNo,
		"total":     len(samplePayments),
		"success":   3,
		"failed":    2,
	})
}

func GetDashboardStats(c echo.Context) error {
	var total, pending, transferred, revisited, overdue, needRectify, conflict, evidenceMissing int64
	database.DB.Model(&models.PaymentApplication{}).Count(&total)
	database.DB.Model(&models.PaymentApplication{}).Where("status = ?", models.StatusPendingAssignment).Count(&pending)
	database.DB.Model(&models.PaymentApplication{}).Where("status = ?", models.StatusTransferred).Count(&transferred)
	database.DB.Model(&models.PaymentApplication{}).Where("status = ?", models.StatusRevisited).Count(&revisited)
	database.DB.Model(&models.PaymentApplication{}).Where("is_overdue = ?", true).Count(&overdue)
	database.DB.Model(&models.PaymentApplication{}).Where("need_rectify = ?", true).Count(&needRectify)
	database.DB.Model(&models.PaymentApplication{}).Where("has_version_conflict = ?", true).Count(&conflict)
	database.DB.Model(&models.PaymentApplication{}).Where("evidence_missing = ?", true).Count(&evidenceMissing)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"total":             total,
		"pending_assignment": pending,
		"transferred":       transferred,
		"revisited":         revisited,
		"overdue":           overdue,
		"need_rectify":      needRectify,
		"version_conflict":  conflict,
		"evidence_missing":  evidenceMissing,
	})
}
