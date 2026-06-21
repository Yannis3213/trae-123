package main

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func writeAuditTrail(formID int, formNo, action, operator, operatorRole, fromStatus, toStatus, evidenceIDs, exceptionReason string) error {
	_, err := DB.Exec(
		"INSERT INTO audit_trails (form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		formID, formNo, action, operator, operatorRole, fromStatus, toStatus, evidenceIDs, exceptionReason,
	)
	return err
}

func getAvailableActions(status, role string) []string {
	actions := []string{}
	switch role {
	case "registrar":
		switch status {
		case "draft":
			actions = append(actions, "rectify")
		case "pending_rectify":
			actions = append(actions, "rectify")
		case "rectifying":
			actions = append(actions, "rectify")
		case "rejected":
			actions = append(actions, "rectify")
		}
	case "supervisor":
		switch status {
		case "pending_process":
			actions = append(actions, "process")
		case "processing":
			actions = append(actions, "process")
		}
	case "reviewer":
		switch status {
		case "pending_review":
			actions = append(actions, "review")
		case "reviewing":
			actions = append(actions, "review")
		}
	}
	return actions
}

func ListConfirmationForms(c *gin.Context) {
	role := c.GetString("role")
	username := c.GetString("username")

	statusFilter := c.Query("status")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var conditions []string
	var args []interface{}

	switch role {
	case "registrar":
		conditions = append(conditions, "(created_by = ? OR current_handler = ?)")
		args = append(args, username, username)
	case "supervisor":
		conditions = append(conditions, "(current_handler = ? OR status IN ('pending_process','processing'))")
		args = append(args, username)
	case "reviewer":
		conditions = append(conditions, "(current_handler = ? OR status IN ('pending_review','reviewing','archived'))")
		args = append(args, username)
	}

	if statusFilter != "" {
		conditions = append(conditions, "status = ?")
		args = append(args, statusFilter)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countSQL := "SELECT COUNT(*) FROM confirmation_forms " + whereClause
	err := DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	querySQL := "SELECT id, form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler, created_at, updated_at FROM confirmation_forms " + whereClause + " ORDER BY updated_at DESC LIMIT ? OFFSET ?"
	queryArgs := append(args, pageSize, offset)

	rows, err := DB.Query(querySQL, queryArgs...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	forms := []gin.H{}
	for rows.Next() {
		var f ConfirmationForm
		err := rows.Scan(&f.ID, &f.FormNo, &f.Title, &f.Version, &f.Status, &f.ConflictType, &f.ConflictReason, &f.CreatedBy, &f.CurrentHandler, &f.CreatedAt, &f.UpdatedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		actions := getAvailableActions(f.Status, role)
		forms = append(forms, gin.H{
			"id":              f.ID,
			"form_no":         f.FormNo,
			"title":           f.Title,
			"version":         f.Version,
			"status":          f.Status,
			"conflict_type":   f.ConflictType,
			"conflict_reason": f.ConflictReason,
			"created_by":      f.CreatedBy,
			"current_handler": f.CurrentHandler,
			"created_at":      f.CreatedAt,
			"updated_at":      f.UpdatedAt,
			"available_actions": actions,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"items": forms,
		"total": total,
		"page":  page,
		"page_size": pageSize,
	})
}

func CreateConfirmationForm(c *gin.Context) {
	var req CreateFormRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "form_no and title required"})
		return
	}

	username := c.GetString("username")

	result, err := DB.Exec(
		"INSERT INTO confirmation_forms (form_no, title, version, status, created_by, current_handler) VALUES (?, ?, 1, 'draft', ?, ?)",
		req.FormNo, req.Title, username, username,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	formID, _ := result.LastInsertId()

	writeAuditTrail(int(formID), req.FormNo, "create", username, c.GetString("role"), "", "draft", "", "")

	c.JSON(http.StatusCreated, gin.H{
		"id":      formID,
		"form_no": req.FormNo,
		"title":   req.Title,
		"status":  "draft",
		"version": 1,
	})
}

func GetConfirmationForm(c *gin.Context) {
	id := c.Param("id")
	role := c.GetString("role")

	var f ConfirmationForm
	err := DB.QueryRow(
		"SELECT id, form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler, created_at, updated_at FROM confirmation_forms WHERE id = ?",
		id,
	).Scan(&f.ID, &f.FormNo, &f.Title, &f.Version, &f.Status, &f.ConflictType, &f.ConflictReason, &f.CreatedBy, &f.CurrentHandler, &f.CreatedAt, &f.UpdatedAt)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "form not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	actions := getAvailableActions(f.Status, role)

	c.JSON(http.StatusOK, gin.H{
		"id":                f.ID,
		"form_no":           f.FormNo,
		"title":             f.Title,
		"version":           f.Version,
		"status":            f.Status,
		"conflict_type":     f.ConflictType,
		"conflict_reason":   f.ConflictReason,
		"created_by":        f.CreatedBy,
		"current_handler":   f.CurrentHandler,
		"created_at":        f.CreatedAt,
		"updated_at":        f.UpdatedAt,
		"available_actions": actions,
	})
}

func RectifyForm(c *gin.Context) {
	id := c.Param("id")
	username := c.GetString("username")
	role := c.GetString("role")

	if role != "registrar" {
		c.JSON(http.StatusForbidden, gin.H{"error": "only registrar can rectify"})
		return
	}

	var f ConfirmationForm
	err := DB.QueryRow(
		"SELECT id, form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler FROM confirmation_forms WHERE id = ?",
		id,
	).Scan(&f.ID, &f.FormNo, &f.Title, &f.Version, &f.Status, &f.ConflictType, &f.ConflictReason, &f.CreatedBy, &f.CurrentHandler)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "form not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	validStatuses := map[string]bool{"draft": true, "pending_rectify": true, "rectifying": true, "rejected": true}
	if !validStatuses[f.Status] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "form cannot be rectified in current status: " + f.Status})
		return
	}

	var req RectifyRequest
	c.ShouldBindJSON(&req)

	fromStatus := f.Status
	newStatus := "pending_process"
	newHandler := "supervisor"

	_, err = DB.Exec(
		"UPDATE confirmation_forms SET status = ?, current_handler = ?, updated_at = ? WHERE id = ?",
		newStatus, newHandler, time.Now().Format(time.RFC3339), id,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	writeAuditTrail(f.ID, f.FormNo, "rectify", username, role, fromStatus, newStatus, req.EvidenceIDs, req.ExceptionReason)

	c.JSON(http.StatusOK, gin.H{
		"id":      f.ID,
		"form_no": f.FormNo,
		"status":  newStatus,
		"message": "rectification completed, moved to pending_process",
	})
}

func ProcessForm(c *gin.Context) {
	id := c.Param("id")
	username := c.GetString("username")
	role := c.GetString("role")

	if role != "supervisor" {
		c.JSON(http.StatusForbidden, gin.H{"error": "only supervisor can process"})
		return
	}

	var f ConfirmationForm
	err := DB.QueryRow(
		"SELECT id, form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler FROM confirmation_forms WHERE id = ?",
		id,
	).Scan(&f.ID, &f.FormNo, &f.Title, &f.Version, &f.Status, &f.ConflictType, &f.ConflictReason, &f.CreatedBy, &f.CurrentHandler)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "form not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	validStatuses := map[string]bool{"pending_process": true, "processing": true}
	if !validStatuses[f.Status] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "form cannot be processed in current status: " + f.Status})
		return
	}

	var req ProcessRequest
	c.ShouldBindJSON(&req)

	fromStatus := f.Status
	var newStatus string
	var newHandler string
	var action string

	if req.Reject {
		newStatus = "pending_rectify"
		newHandler = "registrar"
		action = "reject"
	} else {
		newStatus = "pending_review"
		newHandler = "reviewer"
		action = "process"
	}

	_, err = DB.Exec(
		"UPDATE confirmation_forms SET status = ?, current_handler = ?, updated_at = ? WHERE id = ?",
		newStatus, newHandler, time.Now().Format(time.RFC3339), id,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	writeAuditTrail(f.ID, f.FormNo, action, username, role, fromStatus, newStatus, req.EvidenceIDs, req.ExceptionReason)

	msg := "processed successfully, moved to pending_review"
	if req.Reject {
		msg = "rejected, returned to pending_rectify"
	}

	c.JSON(http.StatusOK, gin.H{
		"id":      f.ID,
		"form_no": f.FormNo,
		"status":  newStatus,
		"message": msg,
	})
}

func ReviewForm(c *gin.Context) {
	id := c.Param("id")
	username := c.GetString("username")
	role := c.GetString("role")

	if role != "reviewer" {
		c.JSON(http.StatusForbidden, gin.H{"error": "only reviewer can review"})
		return
	}

	var f ConfirmationForm
	err := DB.QueryRow(
		"SELECT id, form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler FROM confirmation_forms WHERE id = ?",
		id,
	).Scan(&f.ID, &f.FormNo, &f.Title, &f.Version, &f.Status, &f.ConflictType, &f.ConflictReason, &f.CreatedBy, &f.CurrentHandler)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "form not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	validStatuses := map[string]bool{"pending_review": true, "reviewing": true}
	if !validStatuses[f.Status] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "form cannot be reviewed in current status: " + f.Status})
		return
	}

	var req ReviewRequest
	c.ShouldBindJSON(&req)

	fromStatus := f.Status
	var newStatus string
	var newHandler string
	var action string

	if req.Reject {
		newStatus = "pending_process"
		newHandler = "supervisor"
		action = "reject"
	} else {
		newStatus = "archived"
		newHandler = "reviewer"
		action = "review"
	}

	_, err = DB.Exec(
		"UPDATE confirmation_forms SET status = ?, current_handler = ?, updated_at = ? WHERE id = ?",
		newStatus, newHandler, time.Now().Format(time.RFC3339), id,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	writeAuditTrail(f.ID, f.FormNo, action, username, role, fromStatus, newStatus, req.EvidenceIDs, req.ExceptionReason)

	msg := "reviewed and archived successfully"
	if req.Reject {
		msg = "rejected, returned to pending_process"
	}

	c.JSON(http.StatusOK, gin.H{
		"id":      f.ID,
		"form_no": f.FormNo,
		"status":  newStatus,
		"message": msg,
	})
}

func UploadEvidence(c *gin.Context) {
	id := c.Param("id")
	username := c.GetString("username")

	var form ConfirmationForm
	err := DB.QueryRow("SELECT id, form_no FROM confirmation_forms WHERE id = ?", id).Scan(&form.ID, &form.FormNo)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "form not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var req EvidenceUploadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "file_name and file_path required"})
		return
	}

	result, err := DB.Exec(
		"INSERT INTO form_evidence (form_id, file_name, file_path, uploaded_by) VALUES (?, ?, ?, ?)",
		form.ID, req.FileName, req.FilePath, username,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	evidenceID, _ := result.LastInsertId()

	c.JSON(http.StatusCreated, gin.H{
		"id":         evidenceID,
		"form_id":    form.ID,
		"file_name":  req.FileName,
		"file_path":  req.FilePath,
		"uploaded_by": username,
	})
}

func GetEvidence(c *gin.Context) {
	id := c.Param("id")

	rows, err := DB.Query(
		"SELECT id, form_id, file_name, file_path, uploaded_by, uploaded_at FROM form_evidence WHERE form_id = ? ORDER BY uploaded_at DESC",
		id,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	evidenceList := []gin.H{}
	for rows.Next() {
		var e FormEvidence
		err := rows.Scan(&e.ID, &e.FormID, &e.FileName, &e.FilePath, &e.UploadedBy, &e.UploadedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		evidenceList = append(evidenceList, gin.H{
			"id":          e.ID,
			"form_id":     e.FormID,
			"file_name":   e.FileName,
			"file_path":   e.FilePath,
			"uploaded_by": e.UploadedBy,
			"uploaded_at": e.UploadedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{"items": evidenceList})
}

func GetFormAuditTrails(c *gin.Context) {
	id := c.Param("id")

	rows, err := DB.Query(
		"SELECT id, form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason, created_at FROM audit_trails WHERE form_id = ? ORDER BY created_at DESC",
		id,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	trails := []gin.H{}
	for rows.Next() {
		var t AuditTrail
		err := rows.Scan(&t.ID, &t.FormID, &t.FormNo, &t.Action, &t.Operator, &t.OperatorRole, &t.FromStatus, &t.ToStatus, &t.EvidenceIDs, &t.ExceptionReason, &t.CreatedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		trails = append(trails, gin.H{
			"id":               t.ID,
			"form_id":          t.FormID,
			"form_no":          t.FormNo,
			"action":           t.Action,
			"operator":         t.Operator,
			"operator_role":    t.OperatorRole,
			"from_status":      t.FromStatus,
			"to_status":        t.ToStatus,
			"evidence_ids":     t.EvidenceIDs,
			"exception_reason": t.ExceptionReason,
			"created_at":       t.CreatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{"items": trails})
}

func CreateBatchImport(c *gin.Context) {
	var req BatchImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "items required"})
		return
	}

	username := c.GetString("username")
	role := c.GetString("role")

	batchNo := fmt.Sprintf("BI-%s-%03d", time.Now().Format("2006"), time.Now().UnixNano()%1000)

	tx, err := DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer tx.Rollback()

	result, err := tx.Exec(
		"INSERT INTO batch_imports (batch_no, total, success_count, fail_count, status) VALUES (?, ?, 0, 0, 'importing')",
		batchNo, len(req.Items),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	batchID, _ := result.LastInsertId()

	var successCount, failCount int
	var items []gin.H

	for _, item := range req.Items {
		var failReason string
		var failDetail string
		var itemResult string

		var existingStatus string
		var existingVersion int
		err := tx.QueryRow("SELECT status, version FROM confirmation_forms WHERE form_no = ?", item.FormNo).Scan(&existingStatus, &existingVersion)
		hasEvidence := true

		if err != sql.ErrNoRows && err == nil {
			var evidenceCount int
			tx.QueryRow("SELECT COUNT(*) FROM form_evidence WHERE form_id = (SELECT id FROM confirmation_forms WHERE form_no = ?)", item.FormNo).Scan(&evidenceCount)
			if evidenceCount == 0 {
				hasEvidence = false
			}
		}

		if err == sql.ErrNoRows {
			_, err2 := tx.Exec(
				"INSERT INTO confirmation_forms (form_no, title, version, status, created_by, current_handler) VALUES (?, ?, 1, 'pending_rectify', ?, ?)",
				item.FormNo, item.Title, username, username,
			)
			if err2 != nil {
				itemResult = "fail"
				failReason = "status_conflict"
				failDetail = fmt.Sprintf("failed to create form: %v", err2)
			} else {
				var newFormID int
				tx.QueryRow("SELECT id FROM confirmation_forms WHERE form_no = ?", item.FormNo).Scan(&newFormID)
				writeAuditTrail(newFormID, item.FormNo, "batch_import", username, role, "", "pending_rectify", "", "batch import")
				itemResult = "success"
			}
		} else if err != nil {
			itemResult = "fail"
			failReason = "status_conflict"
			failDetail = fmt.Sprintf("query error: %v", err)
		} else if !hasEvidence {
			itemResult = "fail"
			failReason = "missing_evidence"
			failDetail = "未上传支撑证据文件"
		} else if role != "registrar" {
			itemResult = "fail"
			failReason = "unauthorized"
			failDetail = "当前角色无权导入发布确认单"
		} else if existingVersion < 1 {
			itemResult = "fail"
			failReason = "old_version"
			failDetail = fmt.Sprintf("版本号%d过低", existingVersion)
		} else if existingStatus == "processing" || existingStatus == "reviewing" {
			itemResult = "fail"
			failReason = "status_conflict"
			failDetail = "该发布确认单正在被其他用户处理"
		} else {
			_, err2 := tx.Exec(
				"UPDATE confirmation_forms SET version = version + 1, updated_at = ? WHERE form_no = ?",
				time.Now().Format(time.RFC3339), item.FormNo,
			)
			if err2 != nil {
				itemResult = "fail"
				failReason = "status_conflict"
				failDetail = fmt.Sprintf("更新失败: %v", err2)
			} else {
				var newFormID int
				tx.QueryRow("SELECT id FROM confirmation_forms WHERE form_no = ?", item.FormNo).Scan(&newFormID)
				writeAuditTrail(newFormID, item.FormNo, "batch_import", username, role, existingStatus, existingStatus, "", "batch import version bump")
				itemResult = "success"
			}
		}

		if itemResult == "success" {
			successCount++
		} else {
			failCount++
		}

		_, err3 := tx.Exec(
			"INSERT INTO batch_import_items (batch_id, form_no, title, result, fail_reason, fail_detail) VALUES (?, ?, ?, ?, ?, ?)",
			batchID, item.FormNo, item.Title, itemResult, failReason, failDetail,
		)
		if err3 != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err3.Error()})
			return
		}

		items = append(items, gin.H{
			"form_no":     item.FormNo,
			"title":       item.Title,
			"result":      itemResult,
			"fail_reason": failReason,
			"fail_detail": failDetail,
		})
	}

	_, err = tx.Exec(
		"UPDATE batch_imports SET success_count = ?, fail_count = ?, status = 'completed' WHERE id = ?",
		successCount, failCount, batchID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"batch_id":      batchID,
		"batch_no":      batchNo,
		"total":         len(req.Items),
		"success_count": successCount,
		"fail_count":    failCount,
		"items":         items,
	})
}

func ListBatchImports(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var total int
	DB.QueryRow("SELECT COUNT(*) FROM batch_imports").Scan(&total)

	rows, err := DB.Query(
		"SELECT id, batch_no, total, success_count, fail_count, status, created_at FROM batch_imports ORDER BY created_at DESC LIMIT ? OFFSET ?",
		pageSize, offset,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	batches := []gin.H{}
	for rows.Next() {
		var b BatchImport
		err := rows.Scan(&b.ID, &b.BatchNo, &b.Total, &b.SuccessCount, &b.FailCount, &b.Status, &b.CreatedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		batches = append(batches, gin.H{
			"id":            b.ID,
			"batch_no":      b.BatchNo,
			"total":         b.Total,
			"success_count": b.SuccessCount,
			"fail_count":    b.FailCount,
			"status":        b.Status,
			"created_at":    b.CreatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"items": batches,
		"total": total,
		"page":  page,
		"page_size": pageSize,
	})
}

func GetBatchImport(c *gin.Context) {
	batchID := c.Param("batchId")

	var b BatchImport
	err := DB.QueryRow(
		"SELECT id, batch_no, total, success_count, fail_count, status, created_at FROM batch_imports WHERE id = ?",
		batchID,
	).Scan(&b.ID, &b.BatchNo, &b.Total, &b.SuccessCount, &b.FailCount, &b.Status, &b.CreatedAt)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "batch import not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	rows, err := DB.Query(`
		SELECT 
			bii.id, bii.batch_id, bii.form_no, bii.title, bii.result, bii.fail_reason, bii.fail_detail,
			cf.status AS current_status, cf.conflict_type, cf.conflict_reason
		FROM batch_import_items bii
		LEFT JOIN confirmation_forms cf ON bii.form_no = cf.form_no
		WHERE bii.batch_id = ? 
		ORDER BY bii.id
	`, batchID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	items := []gin.H{}
	for rows.Next() {
		var item BatchImportItem
		var currentStatus, conflictType, conflictReason sql.NullString
		err := rows.Scan(&item.ID, &item.BatchID, &item.FormNo, &item.Title, &item.Result, &item.FailReason, &item.FailDetail,
			&currentStatus, &conflictType, &conflictReason)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		cs := ""
		ct := ""
		cr := ""
		ur := ""
		if currentStatus.Valid {
			cs = currentStatus.String
		}
		if conflictType.Valid {
			ct = conflictType.String
		}
		if conflictReason.Valid {
			cr = conflictReason.String
			if idx := strings.Index(cr, ": "); idx != -1 {
				ur = cr[idx+2:]
			} else {
				ur = cr
			}
		}

		items = append(items, gin.H{
			"id":                 item.ID,
			"batch_id":           item.BatchID,
			"form_no":            item.FormNo,
			"title":              item.Title,
			"result":             item.Result,
			"fail_reason":        item.FailReason,
			"fail_detail":        item.FailDetail,
			"current_status":     cs,
			"conflict_type":      ct,
			"conflict_reason":    cr,
			"unavailable_reason": ur,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"id":            b.ID,
		"batch_no":      b.BatchNo,
		"total":         b.Total,
		"success_count": b.SuccessCount,
		"fail_count":    b.FailCount,
		"status":        b.Status,
		"created_at":    b.CreatedAt,
		"items":         items,
	})
}

func AdvanceBatch(c *gin.Context) {
	batchIDStr := c.Param("batchId")
	batchID, err := strconv.Atoi(batchIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid batch id"})
		return
	}
	username := c.GetString("username")
	role := c.GetString("role")

	var b BatchImport
	err = DB.QueryRow(
		"SELECT id, batch_no, total, success_count, fail_count, status FROM batch_imports WHERE id = ?",
		batchID,
	).Scan(&b.ID, &b.BatchNo, &b.Total, &b.SuccessCount, &b.FailCount, &b.Status)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "batch not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	rows, err := DB.Query(
		"SELECT form_no, title FROM batch_import_items WHERE batch_id = ? AND result = 'success'",
		batchID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	allowedFormNos := make(map[string]bool)
	formTitles := make(map[string]string)
	for rows.Next() {
		var fn, title string
		rows.Scan(&fn, &title)
		allowedFormNos[fn] = true
		formTitles[fn] = title
	}

	failToConflictType := map[string]string{
		"missing_evidence": "status_conflict",
		"unauthorized":     "status_conflict",
		"old_version":      "version_conflict",
		"status_conflict":  "status_conflict",
	}

	var req BatchAdvanceRequestV2
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "items required"})
		return
	}

	var advancedCount, failCount int
	var results []gin.H

	for _, item := range req.Items {
		if !allowedFormNos[item.FormNo] {
			failCount++
			results = append(results, gin.H{
				"form_no":           item.FormNo,
				"result":            "fail",
				"fail_reason":       "unauthorized",
				"fail_detail":       fmt.Sprintf("表单%s不在当前批次的成功导入明细中", item.FormNo),
				"from_status":       "",
				"to_status":         "",
				"current_status":    "",
				"conflict_type":     "status_conflict",
				"conflict_reason":   "unauthorized: 表单不在当前批次的成功导入明细中",
				"unavailable_reason": "表单不在当前批次的成功导入明细中",
				"evidence_ids":      item.EvidenceIDs,
				"client_version":    item.ClientVersion,
				"batch_id":          b.ID,
				"batch_no":          b.BatchNo,
			})
			continue
		}
		var form ConfirmationForm
		err := DB.QueryRow(
			"SELECT id, form_no, status, version, current_handler FROM confirmation_forms WHERE form_no = ?",
			item.FormNo,
		).Scan(&form.ID, &form.FormNo, &form.Status, &form.Version, &form.CurrentHandler)

		itemResult := gin.H{
			"form_no":           item.FormNo,
			"from_status":       form.Status,
			"to_status":         "",
			"current_status":    form.Status,
			"conflict_type":     "",
			"conflict_reason":   "",
			"unavailable_reason": "",
			"evidence_ids":      item.EvidenceIDs,
			"client_version":    item.ClientVersion,
			"batch_id":          b.ID,
			"batch_no":          b.BatchNo,
		}

		if err == sql.ErrNoRows {
			failCount++
			itemResult["result"] = "fail"
			itemResult["fail_reason"] = "status_conflict"
			itemResult["fail_detail"] = "表单不存在"
			itemResult["conflict_type"] = "status_conflict"
			itemResult["conflict_reason"] = "status_conflict: 表单不存在"
			itemResult["unavailable_reason"] = "表单不存在"
			results = append(results, itemResult)
			continue
		}
		if err != nil {
			failCount++
			itemResult["result"] = "fail"
			itemResult["fail_reason"] = "status_conflict"
			itemResult["fail_detail"] = fmt.Sprintf("查询错误: %v", err)
			itemResult["conflict_type"] = "status_conflict"
			itemResult["conflict_reason"] = fmt.Sprintf("status_conflict: 查询错误: %v", err)
			itemResult["unavailable_reason"] = fmt.Sprintf("查询错误: %v", err)
			results = append(results, itemResult)
			continue
		}

		var failReason string
		var failDetail string

		// 检查a: 越权 unauthorized
		switch item.TargetStatus {
		case "pending_rectify", "pending_process":
			if role != "registrar" {
				failReason = "unauthorized"
				failDetail = fmt.Sprintf("当前角色%s无权推进到%s，需registrar角色", role, item.TargetStatus)
			}
		case "pending_review":
			if role != "supervisor" {
				failReason = "unauthorized"
				failDetail = fmt.Sprintf("当前角色%s无权推进到pending_review，需supervisor角色", role)
			}
		case "archived":
			if role != "reviewer" {
				failReason = "unauthorized"
				failDetail = fmt.Sprintf("当前角色%s无权归档，需reviewer角色", role)
			}
		default:
			failReason = "status_conflict"
			failDetail = fmt.Sprintf("不支持的目标状态: %s", item.TargetStatus)
		}

		// 检查b: 缺证据 missing_evidence
		if failReason == "" {
			needsEvidence := map[string]bool{
				"pending_process": true,
				"pending_review":  true,
				"archived":        true,
			}
			if needsEvidence[item.TargetStatus] && strings.TrimSpace(item.EvidenceIDs) == "" {
				failReason = "missing_evidence"
				failDetail = fmt.Sprintf("推进到%s需要上传支撑证据", item.TargetStatus)
			}
		}

		// 检查c: 旧版本 old_version
		if failReason == "" && strings.TrimSpace(item.ClientVersion) != "" {
			clientVer, parseErr := strconv.Atoi(item.ClientVersion)
			if parseErr == nil {
				if clientVer < form.Version {
					failReason = "old_version"
					failDetail = fmt.Sprintf("客户端版本v%d低于服务端版本v%d", clientVer, form.Version)
				}
			}
		}

		// 检查d: 状态冲突 status_conflict
		if failReason == "" {
			if form.Status == "archived" {
				failReason = "status_conflict"
				failDetail = "已归档表单无法变更状态"
			} else {
				allowedTransitions := map[string]map[string]bool{
					"draft":           {"pending_rectify": true, "pending_process": true},
					"pending_rectify": {"pending_rectify": true, "pending_process": true},
					"rectifying":      {"pending_rectify": true, "pending_process": true},
					"rejected":        {"pending_rectify": true, "pending_process": true},
					"pending_process": {"pending_review": true, "pending_rectify": true},
					"processing":      {"pending_review": true, "pending_rectify": true},
					"pending_review":  {"archived": true, "pending_process": true},
					"reviewing":       {"archived": true, "pending_process": true},
				}
				if allowed, ok := allowedTransitions[form.Status]; !ok || !allowed[item.TargetStatus] {
					failReason = "status_conflict"
					failDetail = fmt.Sprintf("当前状态%s无法推进到%s", form.Status, item.TargetStatus)
				}
			}
		}

		if failReason != "" {
			failCount++
			itemResult["result"] = "fail"
			itemResult["fail_reason"] = failReason
			itemResult["fail_detail"] = failDetail
			itemResult["unavailable_reason"] = failDetail
			ct := failToConflictType[failReason]
			cr := failReason + ": " + failDetail
			_, err = DB.Exec(
				"UPDATE confirmation_forms SET conflict_type = ?, conflict_reason = ?, updated_at = ? WHERE id = ?",
				ct, cr, time.Now().Format(time.RFC3339), form.ID,
			)
			if err == nil {
				itemResult["conflict_type"] = ct
				itemResult["conflict_reason"] = cr
			}
			batchPrefix := fmt.Sprintf("[batch_no: %s] ", b.BatchNo)
			writeAuditTrail(form.ID, form.FormNo, "batch_advance", username, role, form.Status, form.Status, item.EvidenceIDs, batchPrefix+failReason+": "+failDetail)
			results = append(results, itemResult)
			continue
		}

		// 所有检查通过，执行更新
		var nextHandler string
		switch item.TargetStatus {
		case "pending_rectify":
			nextHandler = "registrar"
		case "pending_process":
			nextHandler = "supervisor"
		case "pending_review":
			nextHandler = "reviewer"
		case "archived":
			nextHandler = "reviewer"
		}

		var conflictType string
		var conflictReason string
		var unavailableReason string

		// 检测版本冲突
		if strings.TrimSpace(item.ClientVersion) != "" {
			clientVer, parseErr := strconv.Atoi(item.ClientVersion)
			if parseErr == nil && clientVer > 0 && clientVer != form.Version {
				conflictType = "version_conflict"
				unavailableReason = fmt.Sprintf("客户端版本v%d，服务端版本v%d", clientVer, form.Version)
				conflictReason = conflictType + ": " + unavailableReason
			}
		}

		// 更新表单 - 同步写入 conflict_reason（带类型前缀，与审计和失败分支同口径）
		_, err = DB.Exec(
			"UPDATE confirmation_forms SET status = ?, current_handler = ?, conflict_type = ?, conflict_reason = ?, updated_at = ? WHERE id = ?",
			item.TargetStatus, nextHandler, conflictType, conflictReason, time.Now().Format(time.RFC3339), form.ID,
		)
		if err != nil {
			failCount++
			itemResult["result"] = "fail"
			itemResult["fail_reason"] = "status_conflict"
			itemResult["fail_detail"] = fmt.Sprintf("更新失败: %v", err)
			itemResult["conflict_type"] = "status_conflict"
			itemResult["conflict_reason"] = fmt.Sprintf("status_conflict: 更新失败: %v", err)
			itemResult["unavailable_reason"] = fmt.Sprintf("更新失败: %v", err)
			results = append(results, itemResult)
			continue
		}

		// 写审计轨迹
		batchPrefix := fmt.Sprintf("[batch_no: %s] ", b.BatchNo)
		writeAuditTrail(form.ID, form.FormNo, "batch_advance", username, role, form.Status, item.TargetStatus, item.EvidenceIDs, batchPrefix+conflictReason)

		advancedCount++
		itemResult["result"] = "success"
		itemResult["to_status"] = item.TargetStatus
		itemResult["current_status"] = item.TargetStatus
		itemResult["conflict_type"] = conflictType
		itemResult["conflict_reason"] = conflictReason
		itemResult["unavailable_reason"] = unavailableReason
		results = append(results, itemResult)
	}

	c.JSON(http.StatusOK, gin.H{
		"batch_id":       b.ID,
		"batch_no":       b.BatchNo,
		"advanced_count": advancedCount,
		"fail_count":     failCount,
		"total":          len(req.Items),
		"results":        results,
	})
}

func ListAuditTrails(c *gin.Context) {
	formNoFilter := c.Query("form_no")
	actionFilter := c.Query("action")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var conditions []string
	var args []interface{}

	if formNoFilter != "" {
		conditions = append(conditions, "form_no = ?")
		args = append(args, formNoFilter)
	}
	if actionFilter != "" {
		conditions = append(conditions, "action = ?")
		args = append(args, actionFilter)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	DB.QueryRow("SELECT COUNT(*) FROM audit_trails " + whereClause, args...).Scan(&total)

	querySQL := "SELECT id, form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason, created_at FROM audit_trails " + whereClause + " ORDER BY created_at DESC LIMIT ? OFFSET ?"
	queryArgs := append(args, pageSize, offset)

	rows, err := DB.Query(querySQL, queryArgs...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	trails := []gin.H{}
	for rows.Next() {
		var t AuditTrail
		err := rows.Scan(&t.ID, &t.FormID, &t.FormNo, &t.Action, &t.Operator, &t.OperatorRole, &t.FromStatus, &t.ToStatus, &t.EvidenceIDs, &t.ExceptionReason, &t.CreatedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		trails = append(trails, gin.H{
			"id":               t.ID,
			"form_id":          t.FormID,
			"form_no":          t.FormNo,
			"action":           t.Action,
			"operator":         t.Operator,
			"operator_role":    t.OperatorRole,
			"from_status":      t.FromStatus,
			"to_status":        t.ToStatus,
			"evidence_ids":     t.EvidenceIDs,
			"exception_reason": t.ExceptionReason,
			"created_at":       t.CreatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"items": trails,
		"total": total,
		"page":  page,
		"page_size": pageSize,
	})
}

func GetStats(c *gin.Context) {
	stats := StatsResponse{}

	statuses := []struct {
		field  string
		status string
	}{
		{"draft", "draft"},
		{"pending_rectify", "pending_rectify"},
		{"rectifying", "rectifying"},
		{"pending_process", "pending_process"},
		{"processing", "processing"},
		{"pending_review", "pending_review"},
		{"reviewing", "reviewing"},
		{"archived", "archived"},
		{"rejected", "rejected"},
	}

	for _, s := range statuses {
		var count int
		DB.QueryRow("SELECT COUNT(*) FROM confirmation_forms WHERE status = ?", s.status).Scan(&count)
		switch s.field {
		case "draft":
			stats.Draft = count
		case "pending_rectify":
			stats.PendingRectify = count
		case "rectifying":
			stats.Rectifying = count
		case "pending_process":
			stats.PendingProcess = count
		case "processing":
			stats.Processing = count
		case "pending_review":
			stats.PendingReview = count
		case "reviewing":
			stats.Reviewing = count
		case "archived":
			stats.Archived = count
		case "rejected":
			stats.Rejected = count
		}
	}

	DB.QueryRow("SELECT COUNT(*) FROM confirmation_forms").Scan(&stats.Total)

	c.JSON(http.StatusOK, stats)
}
