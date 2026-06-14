package handlers

import (
	"fmt"
	"knowledge-revision/middleware"
	"knowledge-revision/models"
	"knowledge-revision/utils"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type BatchImportRequest struct {
	Source string                       `json:"source" binding:"required"`
	Items  []BatchImportItemRequest     `json:"items" binding:"required"`
	Remark string                       `json:"remark"`
}

type BatchImportItemRequest struct {
	RevisionNo  string `json:"revision_no"`
	Title       string `json:"title" binding:"required"`
	Category    string `json:"category"`
	Description string `json:"description"`
	Status      string `json:"status"`
}

type BatchUpdateRequest struct {
	IDs       []uint `json:"ids" binding:"required"`
	Action    string `json:"action" binding:"required"`
	Opinion   string `json:"opinion"`
	Handler   string `json:"handler"`
	Version   int    `json:"version"`
}

func GetBatchList(c *gin.Context) {
	db := utils.GetDB()

	var batches []models.BatchImport
	db.Order("created_at DESC").Limit(50).Find(&batches)

	var ops []models.BatchOperation
	db.Order("created_at DESC").Limit(50).Find(&ops)

	utils.Success(c, gin.H{
		"imports":   batches,
		"operations": ops,
	})
}

func GetBatchDetail(c *gin.Context) {
	batchNo := c.Param("batchNo")

	db := utils.GetDB()

	var batch models.BatchImport
	if err := db.Where("batch_no = ?", batchNo).First(&batch).Error; err != nil {
		var batchOp models.BatchOperation
		if err := db.Where("batch_no = ?", batchNo).First(&batchOp).Error; err != nil {
			utils.Error(c, 404, "批次不存在")
			return
		}

		var items []models.BatchOperationItem
		db.Where("batch_operation_id = ?", batchOp.ID).Find(&items)

		utils.Success(c, gin.H{
			"type":  "operation",
			"batch": batchOp,
			"items": items,
		})
		return
	}

	var items []models.BatchImportItem
	db.Where("batch_id = ?", batch.ID).Order("line_no ASC").Find(&items)

	utils.Success(c, gin.H{
		"type":  "import",
		"batch": batch,
		"items": items,
	})
}

func BatchImport(c *gin.Context) {
	var req BatchImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if role != models.RoleQualitySupervisor && role != models.RoleServiceManager {
		middleware.LogException(models.ExceptionPermissionDenied, c, "无权限批量导入", "角色: "+string(role), nil, "")
		utils.Error(c, 403, "权限不足")
		return
	}

	db := utils.GetDB()

	batchNo := utils.GenerateBatchNo("BATCH")
	now := time.Now()

	batch := models.BatchImport{
		BatchNo:     batchNo,
		Source:      req.Source,
		TotalCount:  len(req.Items),
		Status:      models.BatchProcessing,
		ImportedBy:  username,
		ImportedAt:  &now,
		Remark:      req.Remark,
	}
	db.Create(&batch)

	successCount := 0
	failCount := 0

	var diffSummary string
	var conflictDetails []string

	for i, item := range req.Items {
		lineNo := i + 1

		batchItem := models.BatchImportItem{
			BatchID:    batch.ID,
			BatchNo:    batchNo,
			LineNo:     lineNo,
			RevisionNo: item.RevisionNo,
			Title:      item.Title,
			Category:   item.Category,
			Description: item.Description,
			Status:     item.Status,
		}

		var existing models.KnowledgeRevision
		exists := false
		if item.RevisionNo != "" {
			result := db.Where("revision_no = ?", item.RevisionNo).First(&existing)
			exists = result.Error == nil
		}

		if exists {
			batchItem.Success = false
			batchItem.FailReason = "重复回填：单据号已存在，不允许覆盖"
			batchItem.IsDuplicate = true
			batchItem.Processed = true
			failCount++

			middleware.LogException(models.ExceptionOverwriteRequest, c,
				fmt.Sprintf("批量导入检测到重复单据: %s", item.RevisionNo),
				"重复回填，已拦截", &existing.ID, batchNo)

			conflictDetails = append(conflictDetails, fmt.Sprintf("第%d行: 单据号%s重复", lineNo, item.RevisionNo))
			db.Create(&batchItem)
			continue
		}

		if item.Status != "" && item.Status != string(models.StatusPendingDispatch) {
			batchItem.Success = false
			batchItem.FailReason = "线上线下冲突：导入状态与系统初始状态不一致"
			batchItem.IsConflict = true
			batchItem.ConflictDetail = fmt.Sprintf("导入状态: %s vs 系统初始状态: %s", item.Status, models.StatusPendingDispatch)
			batchItem.Processed = true
			failCount++

			conflictDetails = append(conflictDetails, fmt.Sprintf("第%d行: 状态冲突", lineNo))
			db.Create(&batchItem)
			continue
		}

		revisionNo := item.RevisionNo
		if revisionNo == "" {
			revisionNo = utils.GenerateRevisionNo("PI")
		}

		revision := models.KnowledgeRevision{
			RevisionNo:      revisionNo,
			Title:           item.Title,
			Category:        item.Category,
			Description:     item.Description,
			Status:          models.StatusPendingDispatch,
			Source:          models.SourceBatch,
			BatchNo:         batchNo,
			Version:         1,
			Priority:        "medium",
			LastOpinion:     "批量导入创建",
			LastOperator:    username,
			LastOperateAt:   &now,
		}

		if err := db.Create(&revision).Error; err != nil {
			batchItem.Success = false
			batchItem.FailReason = "创建失败: " + err.Error()
			batchItem.Processed = true
			failCount++
			db.Create(&batchItem)
			continue
		}

		batchItem.RevisionID = &revision.ID
		batchItem.RevisionNo = revision.RevisionNo
		batchItem.Success = true
		batchItem.Processed = true
		successCount++

		middleware.CreateProcessingRecord(
			revision.ID,
			models.ActionBatchImport,
			"",
			models.StatusPendingDispatch,
			username,
			"",
			fmt.Sprintf("批量导入创建，批次: %s", batchNo),
			"",
			1,
			utils.GetClientIP(c),
		)

		db.Create(&batchItem)
	}

	status := models.BatchCompleted
	if failCount > 0 && successCount > 0 {
		status = models.BatchPartial
	} else if failCount > 0 && successCount == 0 {
		status = models.BatchFailed
	}

	if len(conflictDetails) > 0 {
		diffSummary = fmt.Sprintf("成功%d条，失败%d条。%s", successCount, failCount, joinStrings(conflictDetails, "；"))
	} else {
		diffSummary = fmt.Sprintf("成功%d条，失败%d条", successCount, failCount)
	}

	db.Model(&batch).Updates(map[string]interface{}{
		"success_count": successCount,
		"fail_count":    failCount,
		"status":        status,
		"diff_summary":  diffSummary,
	})

	middleware.LogAudit(models.AuditBatch, c, "批量导入",
		fmt.Sprintf("批次: %s, 共%d条，成功%d，失败%d", batchNo, len(req.Items), successCount, failCount),
		nil, batchNo, true, "")

	utils.Success(c, gin.H{
		"batch_no":      batchNo,
		"total":         len(req.Items),
		"success_count": successCount,
		"fail_count":    failCount,
		"status":        status,
		"diff_summary":  diffSummary,
	})
}

func BatchUpdateStatus(c *gin.Context) {
	var req BatchUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	db := utils.GetDB()

	batchNo := utils.GenerateBatchNo("BATCHOP")

	batchOp := models.BatchOperation{
		BatchNo:       batchNo,
		OperationType: req.Action,
		TotalCount:    len(req.IDs),
		Operator:      username,
		Remark:        req.Opinion,
		Status:        models.BatchProcessing,
	}

	var targetStatus models.RevisionStatus
	switch req.Action {
	case "dispatch":
		targetStatus = models.StatusFeedbackPending
	case "dispatch_revision":
		targetStatus = models.StatusRevisionPending
	case "dispatch_confirm":
		targetStatus = models.StatusConfirmPending
	case "close":
		targetStatus = models.StatusClosed
	default:
		utils.Error(c, 400, "不支持的批量操作")
		return
	}
	batchOp.TargetStatus = targetStatus

	db.Create(&batchOp)

	successCount := 0
	failCount := 0

	operationAction := models.ActionBatchUpdate
	switch req.Action {
	case "dispatch", "dispatch_revision", "dispatch_confirm":
		operationAction = models.ActionDispatch
	case "close":
		operationAction = models.ActionClose
	}

	for _, id := range req.IDs {
		opItem := models.BatchOperationItem{
			BatchOperationID: batchOp.ID,
			RevisionID:       id,
		}

		var revision models.KnowledgeRevision
		if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
			opItem.Success = false
			opItem.FailReason = "单据不存在"
			failCount++
			db.Create(&opItem)
			continue
		}

		opItem.RevisionNo = revision.RevisionNo
		opItem.FromStatus = revision.Status

		canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
		if !canTransition {
			opItem.Success = false
			opItem.FailReason = fmt.Sprintf("状态冲突或角色权限不足：当前状态%s，角色%s不支持该操作", utils.GetStatusName(revision.Status), utils.GetRoleName(role))
			failCount++

			middleware.LogException(models.ExceptionStatusConflict, c,
				fmt.Sprintf("批量变更拦截: %s，状态: %s，角色: %s", revision.RevisionNo, revision.Status, role),
				"批量变更拦截", &revision.ID, batchNo)

			db.Create(&opItem)
			continue
		}

		if (req.Action == "dispatch" || req.Action == "dispatch_revision" || req.Action == "dispatch_confirm") && req.Handler == "" {
			opItem.Success = false
			opItem.FailReason = "派发操作必须指定处理人"
			failCount++
			middleware.LogException(models.ExceptionMissingEvidence, c,
				fmt.Sprintf("批量派发缺少处理人: %s", revision.RevisionNo),
				"批量派发拦截", &revision.ID, batchNo)
			db.Create(&opItem)
			continue
		}

		if revision.CurrentHandler != "" && revision.CurrentHandler != username &&
			(operationAction == models.ActionDispatch || targetStatus == models.StatusFeedbackPending || targetStatus == models.StatusRevisionPending || targetStatus == models.StatusClosed) {
			opItem.Success = false
			opItem.FailReason = fmt.Sprintf("非当前处理人无权处理，当前处理人: %s", revision.CurrentHandler)
			failCount++
			middleware.LogException(models.ExceptionPermissionDenied, c,
				fmt.Sprintf("批量变更非当前处理人: %s，处理人: %s vs %s", revision.RevisionNo, revision.CurrentHandler, username),
				"批量变更拦截", &revision.ID, batchNo)
			db.Create(&opItem)
			continue
		}

		if middleware.CheckDuplicateSubmission(revision.ID, operationAction, username, revision.Version) {
			opItem.Success = false
			opItem.FailReason = fmt.Sprintf("重复提交，版本: %d", revision.Version)
			failCount++
			middleware.LogException(models.ExceptionDuplicateSubmit, c,
				fmt.Sprintf("批量变更重复提交: %s，版本: %d，用户: %s", revision.RevisionNo, revision.Version, username),
				"批量变更拦截", &revision.ID, batchNo)
			db.Create(&opItem)
			continue
		}

		newVersion := revision.Version + 1
		now := time.Now()

		updates := map[string]interface{}{
			"status":          targetStatus,
			"version":         newVersion,
			"last_operator":   username,
			"last_opinion":    req.Opinion,
			"last_operate_at": now,
		}

		if req.Handler != "" {
			updates["current_handler"] = req.Handler
		}

		if err := db.Model(&revision).Updates(updates).Error; err != nil {
			opItem.Success = false
			opItem.FailReason = "更新失败: " + err.Error()
			failCount++
			db.Create(&opItem)
			continue
		}

		opItem.Success = true
		opItem.ToStatus = targetStatus
		successCount++

		middleware.CreateProcessingRecord(
			revision.ID,
			operationAction,
			revision.Status,
			targetStatus,
			username,
			"",
			fmt.Sprintf("批量变更: %s，批次: %s", req.Opinion, batchNo),
			"",
			newVersion,
			utils.GetClientIP(c),
		)

		middleware.LogAudit(models.AuditBatch, c, fmt.Sprintf("批量变更[%s]", req.Action),
			fmt.Sprintf("单据: %s，从%s变更为%s", revision.RevisionNo, utils.GetStatusName(revision.Status), utils.GetStatusName(targetStatus)),
			&revision.ID, batchNo, true, "")

		db.Create(&opItem)
	}

	status := models.BatchCompleted
	if failCount > 0 && successCount > 0 {
		status = models.BatchPartial
	} else if failCount > 0 && successCount == 0 {
		status = models.BatchFailed
	}

	db.Model(&batchOp).Updates(map[string]interface{}{
		"success_count": successCount,
		"fail_count":    failCount,
		"status":        status,
	})

	middleware.LogAudit(models.AuditBatch, c, "批量变更",
		fmt.Sprintf("批次: %s, 操作: %s, 共%d条，成功%d，失败%d", batchNo, req.Action, len(req.IDs), successCount, failCount),
		nil, batchNo, true, "")

	utils.Success(c, gin.H{
		"batch_no":      batchNo,
		"total":         len(req.IDs),
		"success_count": successCount,
		"fail_count":    failCount,
		"status":        status,
	})
}

func RetryBatchItem(c *gin.Context) {
	itemID, err := strconv.ParseUint(c.Param("itemId"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的项目ID")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if role != models.RoleQualitySupervisor {
		utils.Error(c, 403, "权限不足")
		return
	}

	db := utils.GetDB()

	var batchItem models.BatchImportItem
	if err := db.Where("id = ?", itemID).First(&batchItem).Error; err != nil {
		utils.Error(c, 404, "项目不存在")
		return
	}

	if batchItem.Success || !batchItem.Processed {
		utils.Error(c, 400, "该项目无需重试")
		return
	}

	var batch models.BatchImport
	db.Where("id = ?", batchItem.BatchID).First(&batch)

	if batchItem.IsDuplicate {
		utils.Error(c, 400, "重复单据不支持重试，请使用其他单据号")
		return
	}

	now := time.Now()
	revisionNo := batchItem.RevisionNo
	if revisionNo == "" {
		revisionNo = utils.GenerateRevisionNo("PI")
	}

	revision := models.KnowledgeRevision{
		RevisionNo:    revisionNo,
		Title:         batchItem.Title,
		Category:      batchItem.Category,
		Description:   batchItem.Description,
		Status:        models.StatusPendingDispatch,
		Source:        models.SourceBatch,
		BatchNo:       batch.BatchNo,
		Version:       1,
		Priority:      "medium",
		LastOpinion:   "重试批量导入",
		LastOperator:  username,
		LastOperateAt: &now,
	}

	if err := db.Create(&revision).Error; err != nil {
		utils.Error(c, 500, "创建失败: "+err.Error())
		return
	}

	db.Model(&batchItem).Updates(map[string]interface{}{
		"success":     true,
		"fail_reason": "",
		"revision_id": revision.ID,
		"revision_no": revision.RevisionNo,
		"is_conflict": false,
		"retried":     true,
		"retry_count": batchItem.RetryCount + 1,
	})

	middleware.CreateProcessingRecord(
		revision.ID,
		models.ActionBatchImport,
		"",
		models.StatusPendingDispatch,
		username,
		"",
		"重试批量导入成功",
		"",
		1,
		utils.GetClientIP(c),
	)

	var batchModel models.BatchImport
	db.Where("id = ?", batchItem.BatchID).First(&batchModel)
	db.Model(&batchModel).Updates(map[string]interface{}{
		"success_count": batchModel.SuccessCount + 1,
		"fail_count":    batchModel.FailCount - 1,
	})

	middleware.LogAudit(models.AuditBatch, c, "批量导入重试",
		fmt.Sprintf("项目ID: %d, 新单据: %s", itemID, revision.RevisionNo),
		&revision.ID, batch.BatchNo, true, "")

	utils.Success(c, gin.H{
		"message":    "重试成功",
		"revision_id": revision.ID,
		"revision_no": revision.RevisionNo,
	})
}

func joinStrings(ss []string, sep string) string {
	result := ""
	for i, s := range ss {
		if i > 0 {
			result += sep
		}
		result += s
	}
	return result
}
