package handlers

import (
	"encoding/json"
	"fmt"
	"hotel-complaint-system/middleware"
	"hotel-complaint-system/models"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ImportHandler struct {
	db *gorm.DB
}

func NewImportHandler(db *gorm.DB) *ImportHandler {
	return &ImportHandler{db: db}
}

type ImportItem struct {
	ComplaintNo      string `json:"complaint_no"`
	Source           string `json:"source"`
	GuestName        string `json:"guest_name"`
	RoomNo           string `json:"room_no"`
	HotelName        string `json:"hotel_name"`
	ComplaintContent string `json:"complaint_content"`
	ComplaintTime    string `json:"complaint_time"`
	RemedyDeadline   string `json:"remedy_deadline"`
}

type BatchImportRequest struct {
	FileName string       `json:"file_name"`
	Source   string       `json:"source"`
	Items    []ImportItem `json:"items" binding:"required,min=1"`
}

func (h *ImportHandler) BatchImport(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)

	if !middleware.CheckRolePermission(userRole, models.RoleRegistrar) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅投诉处理登记员可批量导入"})
		return
	}

	var req BatchImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	batchNo := fmt.Sprintf("BATCH%s", time.Now().Format("20060102150405"))

	batch := models.ImportBatch{
		BatchNo:        batchNo,
		Source:         req.Source,
		FileName:       req.FileName,
		TotalCount:     len(req.Items),
		ImportedBy:     userID,
		ImportedByName: userName,
		Status:         "completed",
	}
	h.db.Create(&batch)

	successCount := 0
	exceptionCount := 0
	duplicateCount := 0
	diffCount := 0
	var records []models.ImportRecord
	var createdComplaints []models.Complaint

	for idx, item := range req.Items {
		rawData, _ := json.Marshal(item)
		record := models.ImportRecord{
			BatchID:     batch.ID,
			BatchNo:     batchNo,
			ComplaintNo: item.ComplaintNo,
			RowIndex:    idx + 1,
			OriginalData: string(rawData),
			IsSuccess:   false,
		}

		var existing models.Complaint
		err := h.db.Where("complaint_no = ?", item.ComplaintNo).First(&existing).Error

		if err == nil {
			record.ComplaintID = existing.ID
			record.IsDuplicate = true
			record.DuplicateOf = existing.ComplaintNo
			record.IsException = true
			record.ExceptionType = models.ExceptionTypeDuplicate
			record.ExceptionReason = fmt.Sprintf("投诉单号 %s 已存在（批次：%s）", item.ComplaintNo, existing.BatchNo)
			duplicateCount++
			exceptionCount++

			fromStatus := existing.Status
			fromPhase := existing.CurrentPhase
			originalSnapshot, _ := json.Marshal(map[string]interface{}{
				"complaint_no": existing.ComplaintNo,
				"guest_name":   existing.GuestName,
				"room_no":      existing.RoomNo,
				"complaint_content": existing.ComplaintContent,
				"status":       existing.Status,
				"current_phase": existing.CurrentPhase,
			})

			diffInfo := h.compareAndLogDiff(&existing, item, userID, userName, userRole)
			if diffInfo != "" {
				record.IsDiff = true
				record.DiffData = diffInfo
				diffCount++
			}

			existing.Status = models.StatusExceptionBack
			existing.HasException = true
			existing.ExceptionType = models.ExceptionTypeDuplicate
			existing.ExceptionReason = record.ExceptionReason
			h.db.Save(&existing)

			h.createImportLedger(&existing, "duplicate", fromStatus, models.StatusExceptionBack,
				fromPhase, fromPhase,
				"重复导入拦截（原状态："+fromStatus+"，原阶段："+fromPhase+"）",
				models.ExceptionTypeDuplicate, record.ExceptionReason,
				userID, userName, userRole, string(originalSnapshot), diffInfo)

		} else if err != gorm.ErrRecordNotFound {
			record.IsException = true
			record.IsSuccess = false
			record.ExceptionType = "system_error"
			record.ExceptionReason = "系统错误：" + err.Error()
			exceptionCount++
		} else {
			if item.ComplaintNo == "" || item.ComplaintContent == "" || item.Source == "" {
				record.IsException = true
				record.IsSuccess = false
				record.ExceptionType = models.ExceptionTypeMissingMaterial
				record.ExceptionReason = "缺少必填字段：投诉单号、来源或投诉内容"
				exceptionCount++

				h.createImportLedgerRaw(item.ComplaintNo, batchNo, req.Source,
					"missing_field", "", models.StatusExceptionBack,
					"", models.PhaseComplaint,
					"导入缺字段拦截",
					models.ExceptionTypeMissingMaterial, record.ExceptionReason,
					userID, userName, userRole, string(rawData), "")
			} else {
				complaintTime := time.Now()
				if item.ComplaintTime != "" {
					if t, err := time.Parse("2006-01-02 15:04:05", item.ComplaintTime); err == nil {
						complaintTime = t
					} else if t, err := time.Parse("2006-01-02", item.ComplaintTime); err == nil {
						complaintTime = t
					}
				}

				remedyDeadline := complaintTime.AddDate(0, 0, 7)
				if item.RemedyDeadline != "" {
					if t, err := time.Parse("2006-01-02 15:04:05", item.RemedyDeadline); err == nil {
						remedyDeadline = t
					} else if t, err := time.Parse("2006-01-02", item.RemedyDeadline); err == nil {
						remedyDeadline = t
					}
				}

				isOverdue := time.Now().After(remedyDeadline)
				originalSnapshot, _ := json.Marshal(map[string]interface{}{
					"complaint_no":      item.ComplaintNo,
					"guest_name":        item.GuestName,
					"room_no":           item.RoomNo,
					"complaint_content": item.ComplaintContent,
					"source":            item.Source,
				})

				if isOverdue {
					complaint := models.Complaint{
						ComplaintNo:      item.ComplaintNo,
						BatchNo:          batchNo,
						Source:           item.Source,
						GuestName:        item.GuestName,
						RoomNo:           item.RoomNo,
						HotelName:        item.HotelName,
						ComplaintContent: item.ComplaintContent,
						ComplaintTime:    complaintTime,
						CurrentPhase:     models.PhaseComplaint,
						Status:           models.StatusExceptionBack,
						RemedyDeadline:   remedyDeadline,
						IsOverdue:        true,
						HasException:     true,
						ExceptionType:    models.ExceptionTypeTimeout,
						ExceptionReason:  "导入时已超过补救截止日期，系统拦截并停回异常回传队列",
					}

					h.db.Create(&complaint)
					record.ComplaintID = complaint.ID
					record.ComplaintNo = complaint.ComplaintNo
					record.IsException = true
					record.IsSuccess = false
					record.ExceptionType = models.ExceptionTypeTimeout
					record.ExceptionReason = complaint.ExceptionReason
					exceptionCount++

					h.createImportLedger(&complaint, "import_timeout", "", models.StatusExceptionBack,
						"", models.PhaseComplaint,
						"批量导入创建（逾期拦截，停回异常回传队列）",
						models.ExceptionTypeTimeout, complaint.ExceptionReason,
						userID, userName, userRole, string(originalSnapshot), "")

					createdComplaints = append(createdComplaints, complaint)
				} else {
					complaint := models.Complaint{
						ComplaintNo:      item.ComplaintNo,
						BatchNo:          batchNo,
						Source:           item.Source,
						GuestName:        item.GuestName,
						RoomNo:           item.RoomNo,
						HotelName:        item.HotelName,
						ComplaintContent: item.ComplaintContent,
						ComplaintTime:    complaintTime,
						CurrentPhase:     models.PhaseComplaint,
						Status:           models.StatusPendingSign,
						RemedyDeadline:   remedyDeadline,
						IsOverdue:        false,
					}

					h.db.Create(&complaint)
					record.ComplaintID = complaint.ID
					record.ComplaintNo = complaint.ComplaintNo
					record.IsSuccess = true
					successCount++

					h.createImportLedger(&complaint, "import", "", models.StatusPendingSign,
						"", models.PhaseComplaint,
						"批量导入创建", "", "",
						userID, userName, userRole, string(originalSnapshot), "")

					createdComplaints = append(createdComplaints, complaint)
				}
			}
		}

		records = append(records, record)
	}

	for _, r := range records {
		h.db.Create(&r)
	}

	batch.SuccessCount = successCount
	batch.ExceptionCount = exceptionCount
	batch.DuplicateCount = duplicateCount
	batch.DiffCount = diffCount
	h.db.Save(&batch)

	c.JSON(http.StatusOK, gin.H{
		"batch":     batch,
		"records":   records,
		"complaints": createdComplaints,
	})
}

func (h *ImportHandler) compareAndLogDiff(existing *models.Complaint, item ImportItem, userID uint, userName, userRole string) string {
	diffs := map[string]map[string]string{}

	if item.GuestName != "" && item.GuestName != existing.GuestName {
		diffs["guest_name"] = map[string]string{"old": existing.GuestName, "new": item.GuestName}
	}
	if item.RoomNo != "" && item.RoomNo != existing.RoomNo {
		diffs["room_no"] = map[string]string{"old": existing.RoomNo, "new": item.RoomNo}
	}
	if item.HotelName != "" && item.HotelName != existing.HotelName {
		diffs["hotel_name"] = map[string]string{"old": existing.HotelName, "new": item.HotelName}
	}
	if item.ComplaintContent != "" && item.ComplaintContent != existing.ComplaintContent {
		diffs["complaint_content"] = map[string]string{"old": existing.ComplaintContent, "new": item.ComplaintContent}
	}
	if item.Source != "" && item.Source != existing.Source {
		diffs["source"] = map[string]string{"old": existing.Source, "new": item.Source}
	}

	if len(diffs) > 0 {
		diffJSON, _ := json.Marshal(diffs)
		return string(diffJSON)
	}
	return ""
}

func (h *ImportHandler) createImportLedger(complaint *models.Complaint, actionType, fromStatus, toStatus, fromPhase, toPhase, remark, exType, exReason string, operatorID uint, operatorName, operatorRole, originalData, diffData string) {
	ledger := models.ComplaintLedger{
		ComplaintID:     complaint.ID,
		ComplaintNo:     complaint.ComplaintNo,
		BatchNo:         complaint.BatchNo,
		Source:          complaint.Source,
		ActionType:      actionType,
		FromStatus:      fromStatus,
		ToStatus:        toStatus,
		FromPhase:       fromPhase,
		ToPhase:         toPhase,
		OperatorID:      operatorID,
		OperatorName:    operatorName,
		OperatorRole:    operatorRole,
		Remark:          remark,
		ExceptionType:   exType,
		ExceptionReason: exReason,
		OriginalData:    originalData,
		DiffData:        diffData,
	}
	h.db.Create(&ledger)
}

func (h *ImportHandler) createImportLedgerRaw(complaintNo, batchNo, source, actionType, fromStatus, toStatus, fromPhase, toPhase, remark, exType, exReason string, operatorID uint, operatorName, operatorRole, originalData, diffData string) {
	ledger := models.ComplaintLedger{
		ComplaintNo:     complaintNo,
		BatchNo:         batchNo,
		Source:          source,
		ActionType:      actionType,
		FromStatus:      fromStatus,
		ToStatus:        toStatus,
		FromPhase:       fromPhase,
		ToPhase:         toPhase,
		OperatorID:      operatorID,
		OperatorName:    operatorName,
		OperatorRole:    operatorRole,
		Remark:          remark,
		ExceptionType:   exType,
		ExceptionReason: exReason,
		OriginalData:    originalData,
		DiffData:        diffData,
	}
	h.db.Create(&ledger)
}

func (h *ImportHandler) ListBatches(c *gin.Context) {
	var batches []models.ImportBatch
	query := h.db.Order("created_at DESC")

	status := c.Query("status")
	if status != "" {
		query = query.Where("status = ?", status)
	}

	source := c.Query("source")
	if source != "" {
		query = query.Where("source = ?", source)
	}

	if err := query.Find(&batches).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询批次失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": batches})
}

func (h *ImportHandler) GetBatch(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))

	var batch models.ImportBatch
	if err := h.db.First(&batch, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批次不存在"})
		return
	}

	var records []models.ImportRecord
	h.db.Where("batch_id = ?", id).Order("row_index ASC").Find(&records)

	c.JSON(http.StatusOK, gin.H{
		"batch":   batch,
		"records": records,
	})
}
