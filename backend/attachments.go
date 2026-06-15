package main

import (
	"database/sql"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

func AttachmentRoutes(r *gin.RouterGroup) {
	attach := r.Group("/attachments")
	attach.Use(authMiddleware)
	{
		attach.GET("", listAttachmentsHandler)
		attach.POST("", createAttachmentHandler)
	}
}

func getAttachmentsByOrderID(orderID int64) []gin.H {
	rows, err := DB.Query(`
		SELECT id, service_order_id, file_name, file_path, file_type, file_size, uploaded_by, created_at
		FROM attachments WHERE service_order_id = ? ORDER BY id DESC
	`, orderID)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id           int64
			soID         int64
			fileName     string
			filePath     string
			fileType     sql.NullString
			fileSize     sql.NullInt64
			uploadedBy   sql.NullString
			createdAt    string
		)
		rows.Scan(&id, &soID, &fileName, &filePath, &fileType, &fileSize, &uploadedBy, &createdAt)
		list = append(list, gin.H{
			"id":             id,
			"serviceOrderId": soID,
			"fileName":       fileName,
			"filePath":       filePath,
			"fileType":       fileType.String,
			"fileSize":       fileSize.Int64,
			"uploadedBy":     uploadedBy.String,
			"createdAt":      formatTime(createdAt),
		})
	}
	return list
}

func listAttachmentsHandler(c *gin.Context) {
	orderIDStr := c.Query("serviceOrderId")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "50"))

	query := `
		SELECT id, service_order_id, file_name, file_path, file_type, file_size, uploaded_by, created_at
		FROM attachments WHERE 1=1
	`
	countQuery := "SELECT COUNT(*) FROM attachments WHERE 1=1"
	var args []interface{}

	if orderIDStr != "" {
		query += " AND service_order_id = ?"
		countQuery += " AND service_order_id = ?"
		id, _ := strconv.ParseInt(orderIDStr, 10, 64)
		args = append(args, id)
	}

	var total int
	DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " ORDER BY id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id           int64
			soID         int64
			fileName     string
			filePath     string
			fileType     sql.NullString
			fileSize     sql.NullInt64
			uploadedBy   sql.NullString
			createdAt    string
		)
		rows.Scan(&id, &soID, &fileName, &filePath, &fileType, &fileSize, &uploadedBy, &createdAt)
		list = append(list, gin.H{
			"id":             id,
			"serviceOrderId": soID,
			"fileName":       fileName,
			"filePath":       filePath,
			"fileType":       fileType.String,
			"fileSize":       fileSize.Int64,
			"uploadedBy":     uploadedBy.String,
			"createdAt":      formatTime(createdAt),
		})
	}
	c.JSON(http.StatusOK, gin.H{"list": list, "total": total, "page": page, "pageSize": pageSize})
}

func createAttachmentHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	var req struct {
		ServiceOrderID int64  `json:"serviceOrderId"`
		FileName       string `json:"fileName"`
		FilePath       string `json:"filePath"`
		FileType       string `json:"fileType"`
		FileSize       int64  `json:"fileSize"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	result, err := DB.Exec(`
		INSERT INTO attachments (service_order_id, file_name, file_path, file_type, file_size, uploaded_by)
		VALUES (?, ?, ?, ?, ?, ?)
	`, req.ServiceOrderID, req.FileName, req.FilePath, req.FileType, req.FileSize, currentUser.RealName)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	id, _ := result.LastInsertId()
	c.JSON(http.StatusOK, gin.H{"message": "附件已上传", "id": id})
}

func EvidenceRoutes(r *gin.RouterGroup) {
	evid := r.Group("/evidences")
	evid.Use(authMiddleware)
	{
		evid.GET("", listEvidencesHandler)
	}
}

func getStoredRecordsByOrderID(orderID int64) []gin.H {
	rows, err := DB.Query(`
		SELECT id, service_order_id, member_id, member_no, amount, pay_method, operator, evidence_url, created_at
		FROM stored_value_records WHERE service_order_id = ? ORDER BY id DESC
	`, orderID)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			id          int64
			soID        sql.NullInt64
			mID         int64
			mNo         string
			amount      float64
			payMethod   sql.NullString
			operator    sql.NullString
			evidenceURL sql.NullString
			createdAt   string
		)
		rows.Scan(&id, &soID, &mID, &mNo, &amount, &payMethod, &operator, &evidenceURL, &createdAt)
		list = append(list, gin.H{
			"id":             id,
			"serviceOrderId": soID.Int64,
			"memberId":       mID,
			"memberNo":       mNo,
			"amount":         amount,
			"payMethod":      payMethod.String,
			"operator":       operator.String,
			"evidenceUrl":    evidenceURL.String,
			"createdAt":      formatTime(createdAt),
		})
	}
	return list
}

func getConsumeRecordsByOrderID(orderID int64) []gin.H {
	rows, err := DB.Query(`
		SELECT id, service_order_id, member_id, member_no, amount, service_content, doctor, operator, evidence_url, created_at
		FROM consumption_records WHERE service_order_id = ? ORDER BY id DESC
	`, orderID)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			id             int64
			soID           sql.NullInt64
			mID            int64
			mNo            string
			amount         float64
			serviceContent sql.NullString
			doctor         sql.NullString
			operator       sql.NullString
			evidenceURL    sql.NullString
			createdAt      string
		)
		rows.Scan(&id, &soID, &mID, &mNo, &amount, &serviceContent, &doctor, &operator, &evidenceURL, &createdAt)
		list = append(list, gin.H{
			"id":             id,
			"serviceOrderId": soID.Int64,
			"memberId":       mID,
			"memberNo":       mNo,
			"amount":         amount,
			"serviceContent": serviceContent.String,
			"doctor":         doctor.String,
			"operator":       operator.String,
			"evidenceUrl":    evidenceURL.String,
			"createdAt":      formatTime(createdAt),
		})
	}
	return list
}

func getFollowupRecordsByOrderID(orderID int64) []gin.H {
	rows, err := DB.Query(`
		SELECT id, service_order_id, member_id, member_no, followup_type, content, result, next_followup, operator, evidence_url, created_at
		FROM followup_records WHERE service_order_id = ? ORDER BY id DESC
	`, orderID)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			id            int64
			soID          sql.NullInt64
			mID           int64
			mNo           string
			followupType  sql.NullString
			content       sql.NullString
			result        sql.NullString
			nextFollowup  sql.NullString
			operator      sql.NullString
			evidenceURL   sql.NullString
			createdAt     string
		)
		rows.Scan(&id, &soID, &mID, &mNo, &followupType, &content, &result, &nextFollowup, &operator, &evidenceURL, &createdAt)
		nf := ""
		if nextFollowup.Valid {
			nf = nextFollowup.String
			if t, err := time.Parse("2006-01-02 15:04:05", nf); err == nil {
				nf = t.Format("2006-01-02 15:04")
			}
		}
		list = append(list, gin.H{
			"id":             id,
			"serviceOrderId": soID.Int64,
			"memberId":       mID,
			"memberNo":       mNo,
			"followupType":   followupType.String,
			"content":        content.String,
			"result":         result.String,
			"nextFollowup":   nf,
			"operator":       operator.String,
			"evidenceUrl":    evidenceURL.String,
			"createdAt":      formatTime(createdAt),
		})
	}
	return list
}

func getFailuresByOrder(orderNo, batchNo string) []gin.H {
	if batchNo == "" {
		return []gin.H{}
	}
	rows, err := DB.Query(`
		SELECT id, row_index, order_no, member_no, error_reason, raw_data, created_at
		FROM import_failures WHERE batch_no = ? AND (order_no = ? OR order_no = ?)
	`, batchNo, orderNo, orderNo)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			id          int64
			rowIndex    int
			oNo         sql.NullString
			mNo         sql.NullString
			errReason   string
			rawData     sql.NullString
			createdAt   string
		)
		rows.Scan(&id, &rowIndex, &oNo, &mNo, &errReason, &rawData, &createdAt)
		list = append(list, gin.H{
			"id":          id,
			"rowIndex":    rowIndex,
			"orderNo":     oNo.String,
			"memberNo":    mNo.String,
			"errorReason": errReason,
			"rawData":     rawData.String,
			"createdAt":   formatTime(createdAt),
		})
	}
	return list
}

func listEvidencesHandler(c *gin.Context) {
	orderIDStr := c.Query("serviceOrderId")
	if orderIDStr == "" {
		c.JSON(http.StatusOK, gin.H{"stored": []gin.H{}, "consume": []gin.H{}, "followup": []gin.H{}})
		return
	}
	id, _ := strconv.ParseInt(orderIDStr, 10, 64)
	c.JSON(http.StatusOK, gin.H{
		"stored":   getStoredRecordsByOrderID(id),
		"consume":  getConsumeRecordsByOrderID(id),
		"followup": getFollowupRecordsByOrderID(id),
	})
}
