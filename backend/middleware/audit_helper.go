package middleware

import (
	"knowledge-revision/models"
	"knowledge-revision/utils"
	"time"

	"github.com/gin-gonic/gin"
)

func LogException(excType models.ExceptionType, c *gin.Context, detail string, evidence string, revisionID *uint, batchNo string) {
	username, _, _ := utils.GetCurrentUser(c)

	exception := models.ExceptionLog{
		ExceptionType: excType,
		Operator:      username,
		RequestPath:   c.Request.URL.Path,
		RequestMethod: c.Request.Method,
		Detail:        detail,
		Evidence:      evidence,
		IPAddress:     utils.GetClientIP(c),
		Resolved:      false,
	}

	if revisionID != nil {
		exception.RevisionID = *revisionID
	}
	if batchNo != "" {
		exception.BatchNo = batchNo
	}

	db := utils.GetDB()
	db.Create(&exception)
}

func LogAudit(auditType models.AuditType, c *gin.Context, action string, detail string, revisionID *uint, batchNo string, success bool, failReason string) {
	username, _, _ := utils.GetCurrentUser(c)

	audit := models.AuditLog{
		AuditType:    auditType,
		Operator:     username,
		Action:       action,
		Detail:       detail,
		IPAddress:    utils.GetClientIP(c),
		Success:      success,
		FailReason:   failReason,
	}

	if revisionID != nil {
		audit.RevisionID = *revisionID
	}
	if batchNo != "" {
		audit.BatchNo = batchNo
	}

	db := utils.GetDB()
	db.Create(&audit)
}

func CreateProcessingRecord(revisionID uint, action models.ProcessingAction, fromStatus models.RevisionStatus, toStatus models.RevisionStatus, operator string, operatorName string, opinion string, evidence string, version int, ip string) error {
	record := models.ProcessingRecord{
		RevisionID:   revisionID,
		Action:       action,
		FromStatus:   fromStatus,
		ToStatus:     toStatus,
		Operator:     operator,
		OperatorName: operatorName,
		Opinion:      opinion,
		Evidence:     evidence,
		Version:      version,
		IPAddress:    ip,
	}

	db := utils.GetDB()
	return db.Create(&record).Error
}

func CheckDuplicateSubmission(revisionID uint, action models.ProcessingAction, operator string, version int) bool {
	db := utils.GetDB()
	var count int64
	db.Model(&models.ProcessingRecord{}).Where("revision_id = ? AND action = ? AND operator = ? AND version >= ?",
		revisionID, action, operator, version).Count(&count)
	return count > 0
}

func UpdateLastOperator(revisionID uint, operator string, opinion string) error {
	db := utils.GetDB()
	now := time.Now()
	return db.Model(&models.KnowledgeRevision{}).Where("id = ?", revisionID).Updates(map[string]interface{}{
		"last_operator":  operator,
		"last_opinion":   opinion,
		"last_operate_at": now,
	}).Error
}
