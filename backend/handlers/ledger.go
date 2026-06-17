package handlers

import (
	"hotel-complaint-system/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type LedgerHandler struct {
	db *gorm.DB
}

func NewLedgerHandler(db *gorm.DB) *LedgerHandler {
	return &LedgerHandler{db: db}
}

func (h *LedgerHandler) List(c *gin.Context) {
	complaintID := c.Query("complaint_id")
	complaintNo := c.Query("complaint_no")
	batchNo := c.Query("batch_no")
	actionType := c.Query("action_type")
	hasException := c.Query("has_exception")

	query := h.db.Model(&models.ComplaintLedger{}).Order("created_at DESC")

	if complaintID != "" {
		query = query.Where("complaint_id = ?", complaintID)
	}
	if complaintNo != "" {
		query = query.Where("complaint_no = ?", complaintNo)
	}
	if batchNo != "" {
		query = query.Where("batch_no = ?", batchNo)
	}
	if actionType != "" {
		query = query.Where("action_type = ?", actionType)
	}
	if hasException == "true" {
		query = query.Where("exception_type IS NOT NULL AND exception_type != ''")
	}

	var ledgers []models.ComplaintLedger
	var total int64

	query.Count(&total)

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	offset := (page - 1) * pageSize

	if err := query.Offset(offset).Limit(pageSize).Find(&ledgers).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询台账失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":       ledgers,
		"total":      total,
		"page":       page,
		"page_size":  pageSize,
	})
}

func (h *LedgerHandler) Get(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))

	var ledger models.ComplaintLedger
	if err := h.db.First(&ledger, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "台账记录不存在"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": ledger})
}
