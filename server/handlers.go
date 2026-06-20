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

	rows, err := DB.Query(
		"SELECT id, batch_id, form_no, title, result, fail_reason, fail_detail FROM batch_import_items WHERE batch_id = ? ORDER BY id",
		batchID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	items := []gin.H{}
	for rows.Next() {
		var item BatchImportItem
		err := rows.Scan(&item.ID, &item.BatchID, &item.FormNo, &item.Title, &item.Result, &item.FailReason, &item.FailDetail)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		items = append(items, gin.H{
			"id":          item.ID,
			"batch_id":    item.BatchID,
			"form_no":     item.FormNo,
			"title":       item.Title,
			"result":      item.Result,
			"fail_reason": item.FailReason,
			"fail_detail": item.FailDetail,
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
	batchID := c.Param("batchId")
	username := c.GetString("username")
	role := c.GetString("role")

	var req BatchAdvanceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "target_status required"})
		return
	}

	var b BatchImport
	err := DB.QueryRow(
		"SELECT id, batch_no, total, success_count, fail_count, status FROM batch_imports WHERE id = ?",
		batchID,
	).Scan(&b.ID, &b.BatchNo, &b.Total, &b.SuccessCount, &b.FailCount, &b.Status)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "batch import not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	rows, err := DB.Query(
		"SELECT id, form_no, title FROM batch_import_items WHERE batch_id = ? AND result = 'success'",
		batchID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	type advanceItem struct {
		ID     int
		FormNo string
		Title  string
	}
	var successItems []advanceItem
	for rows.Next() {
		var ai advanceItem
		rows.Scan(&ai.ID, &ai.FormNo, &ai.Title)
		successItems = append(successItems, ai)
	}

	var advancedCount, failCount int
	var results []gin.H

	for _, item := range successItems {
		var f ConfirmationForm
		err := DB.QueryRow(
			"SELECT id, form_no, status, version FROM confirmation_forms WHERE form_no = ?",
			item.FormNo,
		).Scan(&f.ID, &f.FormNo, &f.Status, &f.Version)

		if err != nil {
			failCount++
			results = append(results, gin.H{
				"form_no":     item.FormNo,
				"result":      "fail",
				"fail_reason": "status_conflict",
				"fail_detail": "form not found",
			})
			continue
		}

		var newStatus string
		var newHandler string
		canAdvance := true
		var advanceFailReason string
		var advanceFailDetail string

		switch req.TargetStatus {
		case "pending_rectify":
			if role != "registrar" {
				canAdvance = false
				advanceFailReason = "unauthorized"
				advanceFailDetail = "当前角色无权执行补正"
			} else {
				newStatus = "pending_rectify"
				newHandler = "registrar"
			}
		case "pending_process":
			if role != "registrar" {
				canAdvance = false
				advanceFailReason = "unauthorized"
				advanceFailDetail = "当前角色无权推进到办理"
			} else if f.Status != "pending_rectify" && f.Status != "rectifying" && f.Status != "draft" {
				canAdvance = false
				advanceFailReason = "status_conflict"
				advanceFailDetail = fmt.Sprintf("当前状态%s无法推进到pending_process", f.Status)
			} else {
				newStatus = "pending_process"
				newHandler = "supervisor"
			}
		case "pending_review":
			if role != "supervisor" {
				canAdvance = false
				advanceFailReason = "unauthorized"
				advanceFailDetail = "当前角色无权推进到复核"
			} else if f.Status != "pending_process" && f.Status != "processing" {
				canAdvance = false
				advanceFailReason = "status_conflict"
				advanceFailDetail = fmt.Sprintf("当前状态%s无法推进到pending_review", f.Status)
			} else {
				newStatus = "pending_review"
				newHandler = "reviewer"
			}
		case "archived":
			if role != "reviewer" {
				canAdvance = false
				advanceFailReason = "unauthorized"
				advanceFailDetail = "当前角色无权归档"
			} else if f.Status != "pending_review" && f.Status != "reviewing" {
				canAdvance = false
				advanceFailReason = "status_conflict"
				advanceFailDetail = fmt.Sprintf("当前状态%s无法推进到archived", f.Status)
			} else {
				newStatus = "archived"
				newHandler = "reviewer"
			}
		default:
			canAdvance = false
			advanceFailReason = "status_conflict"
			advanceFailDetail = fmt.Sprintf("不支持的目标状态: %s", req.TargetStatus)
		}

		if !canAdvance {
			failCount++
			results = append(results, gin.H{
				"form_no":     item.FormNo,
				"result":      "fail",
				"fail_reason": advanceFailReason,
				"fail_detail": advanceFailDetail,
			})
			continue
		}

		var conflictType string
		var conflictReason string

		if f.Version > 0 && req.TargetStatus == "archived" {
			var latestVersion int
			DB.QueryRow("SELECT MAX(version) FROM confirmation_forms WHERE form_no = ?", f.FormNo).Scan(&latestVersion)
			if latestVersion > f.Version {
				conflictType = "version_conflict"
				conflictReason = fmt.Sprintf("服务端版本已更新至v%d", latestVersion)
				DB.Exec(
					"UPDATE confirmation_forms SET conflict_type = ?, conflict_reason = ? WHERE id = ?",
					conflictType, conflictReason, f.ID,
				)
			}
		}

		fromStatus := f.Status
		_, err = DB.Exec(
			"UPDATE confirmation_forms SET status = ?, current_handler = ?, updated_at = ? WHERE id = ?",
			newStatus, newHandler, time.Now().Format(time.RFC3339), f.ID,
		)
		if err != nil {
			failCount++
			results = append(results, gin.H{
				"form_no":     item.FormNo,
				"result":      "fail",
				"fail_reason": "status_conflict",
				"fail_detail": err.Error(),
			})
			continue
		}

		writeAuditTrail(f.ID, f.FormNo, "batch_advance", username, role, fromStatus, newStatus, "", conflictReason)
		advancedCount++

		resultEntry := gin.H{
			"form_no":        item.FormNo,
			"result":         "success",
			"from_status":    fromStatus,
			"to_status":      newStatus,
			"conflict_type":  conflictType,
			"conflict_reason": conflictReason,
		}
		results = append(results, resultEntry)
	}

	c.JSON(http.StatusOK, gin.H{
		"batch_id":       b.ID,
		"batch_no":       b.BatchNo,
		"advanced_count": advancedCount,
		"fail_count":     failCount,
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
