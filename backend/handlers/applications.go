package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"gas-application-system/db"
	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func ListApplications(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)
	status := c.QueryParam("status")
	handlerID := c.QueryParam("current_handler_id")

	query := "SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE 1=1"
	args := []interface{}{}

	if status != "" {
		query += " AND status = ?"
		args = append(args, status)
	}
	if handlerID != "" {
		query += " AND current_handler_id = ?"
		args = append(args, handlerID)
	}

	switch claims.Role {
	case "customer_service":
		query += " AND (status = 'pending_dispatch' OR status = 'returned' OR current_handler_id IS NULL)"
	case "safety_supervisor":
		query += " AND (status IN ('pending_dispatch', 'processing', 'returned') OR current_handler_id = ?)"
		args = append(args, claims.UserID)
	case "operations_manager":
	default:
	}

	query += " ORDER BY created_at DESC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	applications := []models.Application{}
	for rows.Next() {
		var app models.Application
		var handlerID sql.NullInt64
		var deadline, createdAt, updatedAt sql.NullString
		if err := rows.Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt); err != nil {
			return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		if handlerID.Valid {
			hid := int(handlerID.Int64)
			app.CurrentHandlerID = &hid
			app.CurrentHandlerName = getUserDisplayName(hid)
		}
		if deadline.Valid {
			t, _ := time.Parse("2006-01-02 15:04:05-07:00", deadline.String)
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02T15:04:05Z07:00", deadline.String)
			}
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02 15:04:05", deadline.String)
			}
			app.Deadline = &t
		}
		if createdAt.Valid {
			t, _ := time.Parse("2006-01-02 15:04:05-07:00", createdAt.String)
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02T15:04:05Z07:00", createdAt.String)
			}
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02 15:04:05", createdAt.String)
			}
			app.CreatedAt = &t
		}
		if updatedAt.Valid {
			t, _ := time.Parse("2006-01-02 15:04:05-07:00", updatedAt.String)
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02T15:04:05Z07:00", updatedAt.String)
			}
			if t.IsZero() {
				t, _ = time.Parse("2006-01-02 15:04:05", updatedAt.String)
			}
			app.UpdatedAt = &t
		}
		applications = append(applications, app)
	}

	return c.JSON(http.StatusOK, applications)
}

func GetApplication(c echo.Context) error {
	id := c.Param("id")
	var app models.Application
	var handlerID sql.NullInt64
	var deadline, createdAt, updatedAt sql.NullString
	err := db.DB.QueryRow(
		"SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE id = ?",
		id,
	).Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if handlerID.Valid {
		hid := int(handlerID.Int64)
		app.CurrentHandlerID = &hid
		app.CurrentHandlerName = getUserDisplayName(hid)
	}
	app.Deadline = parseNullableTime(deadline)
	app.CreatedAt = parseNullableTime(createdAt)
	app.UpdatedAt = parseNullableTime(updatedAt)

	attachments, _ := queryAttachments(id)
	records, _ := queryProcessingRecords(id)
	auditNotes, _ := queryAuditNotes(id)
	exceptionLogs, _ := queryExceptionLogs(id)

	return c.JSON(http.StatusOK, models.ApplicationDetail{
		Application:       app,
		Attachments:       attachments,
		ProcessingRecords: records,
		AuditNotes:        auditNotes,
		ExceptionLogs:     exceptionLogs,
	})
}

func CreateApplication(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)
	if claims.Role != "customer_service" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "仅客服坐席可创建申请"})
	}

	var app models.Application
	if err := c.Bind(&app); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if app.ApplicantName == "" || app.ApplicantPhone == "" || app.Address == "" || app.GasType == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "必填字段不能为空"})
	}

	now := time.Now()
	deadline := now.Add(15 * 24 * time.Hour)
	app.Status = "pending_dispatch"
	app.Version = 1
	app.CreatedAt = &now
	app.UpdatedAt = &now
	app.Deadline = &deadline

	res, err := db.DB.Exec(
		"INSERT INTO applications (applicant_name, applicant_phone, address, gas_type, status, version, deadline, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		app.ApplicantName, app.ApplicantPhone, app.Address, app.GasType, app.Status, app.Version, deadline, now, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	id, _ := res.LastInsertId()
	app.ID = int(id)

	return c.JSON(http.StatusCreated, app)
}

func ProcessApplication(c echo.Context) error {
	id := c.Param("id")
	claims := c.Get("claims").(*models.Claims)

	var req models.ProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}

	var app models.Application
	var handlerID sql.NullInt64
	var deadline, createdAt, updatedAt sql.NullString
	err := db.DB.QueryRow(
		"SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE id = ?",
		id,
	).Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if handlerID.Valid {
		hid := int(handlerID.Int64)
		app.CurrentHandlerID = &hid
	}
	app.Deadline = parseNullableTime(deadline)

	if app.Version != req.Version {
		return c.JSON(http.StatusConflict, map[string]string{"error": "版本冲突，请刷新后重试"})
	}

	var newStatus string
	var newHandlerID *int

	switch app.Status {
	case "pending_dispatch":
		if claims.Role != "safety_supervisor" {
			return c.JSON(http.StatusForbidden, map[string]string{"error": "仅安检主管可接单"})
		}
		newStatus = "processing"
		newHandlerID = &claims.UserID

	case "processing":
		if claims.Role != "safety_supervisor" {
			return c.JSON(http.StatusForbidden, map[string]string{"error": "仅安检主管可处理"})
		}
		if app.CurrentHandlerID == nil || *app.CurrentHandlerID != claims.UserID {
			return c.JSON(http.StatusForbidden, map[string]string{"error": "非当前处理人"})
		}
		missing := checkEvidence(id, []string{"gas_opening", "document_verification"})
		if req.Result == "missing_materials" {
			newStatus = "returned"
			newHandlerID = nil
			reason := "缺少凭证: "
			if len(missing) > 0 {
				for i, m := range missing {
					if i > 0 {
						reason += ", "
					}
					reason += m
				}
			} else {
				reason += "未上传"
			}
			_, _ = db.DB.Exec(
				"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
				id, "missing_materials", reason, claims.UserID, time.Now(),
			)
		} else {
			if len(missing) > 0 {
				return c.JSON(http.StatusBadRequest, map[string]interface{}{
					"error":         "缺少必要凭证",
					"missing_types": missing,
				})
			}
			if req.Result == "overdue" {
				newStatus = "overdue"
			} else {
				newStatus = "pending_review"
			}
			newHandlerID = nil
		}

	case "pending_review":
		if claims.Role != "operations_manager" {
			return c.JSON(http.StatusForbidden, map[string]string{"error": "仅运营负责人可审核"})
		}
		missing := checkEvidence(id, []string{"gas_opening", "document_verification", "ignition_appointment"})
		if req.Result == "missing_materials" {
			newStatus = "returned"
			newHandlerID = nil
			reason := "缺少凭证: "
			if len(missing) > 0 {
				for i, m := range missing {
					if i > 0 {
						reason += ", "
					}
					reason += m
				}
			} else {
				reason += "未上传"
			}
			_, _ = db.DB.Exec(
				"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
				id, "missing_materials", reason, claims.UserID, time.Now(),
			)
		} else {
			if len(missing) > 0 {
				return c.JSON(http.StatusBadRequest, map[string]interface{}{
					"error":         "缺少必要凭证",
					"missing_types": missing,
				})
			}
			if req.Result == "overdue" {
				newStatus = "overdue"
			} else {
				newStatus = "closed"
			}
			newHandlerID = nil
		}

	default:
		return c.JSON(http.StatusBadRequest, map[string]string{"error": fmt.Sprintf("当前状态 %s 不可执行此操作", app.Status)})
	}

	now := time.Now()
	_, err = db.DB.Exec(
		"UPDATE applications SET status = ?, current_handler_id = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
		newStatus, newHandlerID, now, id, req.Version,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	var result string
	if req.Result != "" {
		result = req.Result
	} else {
		result = "normal"
	}
	_, err = db.DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		id, claims.UserID, req.Action, result, req.Notes, req.Version+1, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	if result == "overdue" {
		_, _ = db.DB.Exec(
			"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
			id, "overdue", "处理超期", claims.UserID, now,
		)
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"id":      id,
		"status":  newStatus,
		"version": req.Version + 1,
	})
}

func ReturnApplication(c echo.Context) error {
	id := c.Param("id")
	claims := c.Get("claims").(*models.Claims)

	var req models.ReturnRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}

	var app models.Application
	var handlerID sql.NullInt64
	var deadline, createdAt, updatedAt sql.NullString
	err := db.DB.QueryRow(
		"SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE id = ?",
		id,
	).Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if handlerID.Valid {
		hid := int(handlerID.Int64)
		app.CurrentHandlerID = &hid
	}

	if app.Version != req.Version {
		return c.JSON(http.StatusConflict, map[string]string{"error": "版本冲突，请刷新后重试"})
	}

	var newHandlerID *int
	switch claims.Role {
	case "safety_supervisor":
		if app.Status != "processing" && app.Status != "pending_dispatch" {
			return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不可退回"})
		}
		newHandlerID = nil
	case "operations_manager":
		if app.Status != "pending_review" {
			return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不可退回"})
		}
		newHandlerID = nil
	default:
		return c.JSON(http.StatusForbidden, map[string]string{"error": "无权退回"})
	}

	now := time.Now()
	_, err = db.DB.Exec(
		"UPDATE applications SET status = 'returned', current_handler_id = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
		newHandlerID, now, id, req.Version,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	_, err = db.DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		id, claims.UserID, "退回", "returned", req.Notes, req.Version+1, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	reason := req.Notes
	if reason == "" {
		reason = "申请被退回"
	}
	_, _ = db.DB.Exec(
		"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
		id, "returned", reason, claims.UserID, now,
	)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"id":      id,
		"status":  "returned",
		"version": req.Version + 1,
	})
}

func ResubmitApplication(c echo.Context) error {
	id := c.Param("id")
	claims := c.Get("claims").(*models.Claims)

	if claims.Role != "customer_service" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "仅客服坐席可补正提交"})
	}

	var req models.ResubmitRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}

	var app models.Application
	var handlerID sql.NullInt64
	var deadline, createdAt, updatedAt sql.NullString
	err := db.DB.QueryRow(
		"SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE id = ?",
		id,
	).Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if handlerID.Valid {
		hid := int(handlerID.Int64)
		app.CurrentHandlerID = &hid
	}
	app.Deadline = parseNullableTime(deadline)
	app.CreatedAt = parseNullableTime(createdAt)
	app.UpdatedAt = parseNullableTime(updatedAt)

	if app.Status != "returned" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅退回状态可补正提交"})
	}

	if app.Version != req.Version {
		return c.JSON(http.StatusConflict, map[string]string{"error": "版本冲突，请刷新后重试"})
	}

	now := time.Now()
	_, err = db.DB.Exec(
		"UPDATE applications SET status = 'pending_dispatch', current_handler_id = NULL, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
		now, id, req.Version,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	_, err = db.DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		id, claims.UserID, "补正提交", "normal", req.Notes, req.Version+1, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	app.Status = "pending_dispatch"
	app.CurrentHandlerID = nil
	app.CurrentHandlerName = ""
	app.Version = req.Version + 1
	app.UpdatedAt = &now

	return c.JSON(http.StatusOK, app)
}

func GetEvidence(c echo.Context) error {
	id := c.Param("id")

	rows, err := db.DB.Query(
		"SELECT id, application_id, evidence_type, file_name, description, uploaded_at FROM attachments WHERE application_id = ?",
		id,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	evidenceMap := map[string][]models.Attachment{
		"gas_opening":           {},
		"document_verification": {},
		"ignition_appointment":  {},
	}

	for rows.Next() {
		var att models.Attachment
		var uploadedAt sql.NullString
		if err := rows.Scan(&att.ID, &att.ApplicationID, &att.EvidenceType, &att.FileName, &att.Description, &uploadedAt); err != nil {
			continue
		}
		att.UploadedAt = parseNullableTime(uploadedAt)
		if list, ok := evidenceMap[att.EvidenceType]; ok {
			evidenceMap[att.EvidenceType] = append(list, att)
		} else {
			evidenceMap[att.EvidenceType] = []models.Attachment{att}
		}
	}

	allTypes := []string{"gas_opening", "document_verification", "ignition_appointment"}
	missing := []string{}
	for _, t := range allTypes {
		if len(evidenceMap[t]) == 0 {
			missing = append(missing, t)
		}
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"evidence":      evidenceMap,
		"missing_types": missing,
	})
}

func AddAttachment(c echo.Context) error {
	id := c.Param("id")
	claims := c.Get("claims").(*models.Claims)

	var req models.AddAttachmentRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if req.EvidenceType == "" || req.FileName == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "凭证类型和文件名不能为空"})
	}

	validTypes := map[string]bool{"gas_opening": true, "document_verification": true, "ignition_appointment": true}
	if !validTypes[req.EvidenceType] {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "无效的凭证类型"})
	}

	var exists int
	db.DB.QueryRow("SELECT COUNT(*) FROM applications WHERE id = ?", id).Scan(&exists)
	if exists == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	now := time.Now()
	res, err := db.DB.Exec(
		"INSERT INTO attachments (application_id, evidence_type, file_name, description, uploaded_at) VALUES (?, ?, ?, ?, ?)",
		id, req.EvidenceType, req.FileName, req.Description, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	attID, _ := res.LastInsertId()

	_, _ = db.DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		id, claims.UserID, "添加凭证", "normal", fmt.Sprintf("添加%s凭证: %s", req.EvidenceType, req.FileName), 0, now,
	)

	return c.JSON(http.StatusCreated, map[string]interface{}{
		"id":             attID,
		"application_id": id,
		"evidence_type":  req.EvidenceType,
		"file_name":      req.FileName,
		"description":    req.Description,
		"uploaded_at":    now,
	})
}

func AddAuditNote(c echo.Context) error {
	id := c.Param("id")
	claims := c.Get("claims").(*models.Claims)

	var req models.AddAuditNoteRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if req.Content == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "备注内容不能为空"})
	}

	var exists int
	db.DB.QueryRow("SELECT COUNT(*) FROM applications WHERE id = ?", id).Scan(&exists)
	if exists == 0 {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	now := time.Now()
	res, err := db.DB.Exec(
		"INSERT INTO audit_notes (application_id, operator_id, content, created_at) VALUES (?, ?, ?, ?)",
		id, claims.UserID, req.Content, now,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	noteID, _ := res.LastInsertId()

	return c.JSON(http.StatusCreated, map[string]interface{}{
		"id":             noteID,
		"application_id": id,
		"operator_id":    claims.UserID,
		"content":        req.Content,
		"created_at":     now,
	})
}

func checkEvidence(appID string, requiredTypes []string) []string {
	rows, err := db.DB.Query(
		"SELECT DISTINCT evidence_type FROM attachments WHERE application_id = ?",
		appID,
	)
	if err != nil {
		return requiredTypes
	}
	defer rows.Close()

	existing := map[string]bool{}
	for rows.Next() {
		var t string
		if err := rows.Scan(&t); err == nil {
			existing[t] = true
		}
	}

	missing := []string{}
	for _, t := range requiredTypes {
		if !existing[t] {
			missing = append(missing, t)
		}
	}
	return missing
}

func findSafetySupervisor() int {
	var id int
	err := db.DB.QueryRow("SELECT id FROM users WHERE role = 'safety_supervisor' LIMIT 1").Scan(&id)
	if err != nil {
		return 0
	}
	return id
}

func getUserDisplayName(userID int) string {
	var displayName string
	err := db.DB.QueryRow("SELECT display_name FROM users WHERE id = ?", userID).Scan(&displayName)
	if err != nil {
		return ""
	}
	return displayName
}

func queryAttachments(appID string) ([]models.Attachment, error) {
	rows, err := db.DB.Query(
		"SELECT id, application_id, evidence_type, file_name, description, uploaded_at FROM attachments WHERE application_id = ?",
		appID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []models.Attachment{}
	for rows.Next() {
		var att models.Attachment
		var uploadedAt sql.NullString
		if err := rows.Scan(&att.ID, &att.ApplicationID, &att.EvidenceType, &att.FileName, &att.Description, &uploadedAt); err != nil {
			continue
		}
		att.UploadedAt = parseNullableTime(uploadedAt)
		result = append(result, att)
	}
	return result, nil
}

func queryProcessingRecords(appID string) ([]models.ProcessingRecord, error) {
	rows, err := db.DB.Query(
		"SELECT id, application_id, handler_id, action, result, notes, version, created_at FROM processing_records WHERE application_id = ? ORDER BY created_at",
		appID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []models.ProcessingRecord{}
	for rows.Next() {
		var rec models.ProcessingRecord
		var createdAt sql.NullString
		if err := rows.Scan(&rec.ID, &rec.ApplicationID, &rec.HandlerID, &rec.Action, &rec.Result, &rec.Notes, &rec.Version, &createdAt); err != nil {
			continue
		}
		rec.CreatedAt = parseNullableTime(createdAt)
		result = append(result, rec)
	}
	return result, nil
}

func queryAuditNotes(appID string) ([]models.AuditNote, error) {
	rows, err := db.DB.Query(
		"SELECT id, application_id, operator_id, content, created_at FROM audit_notes WHERE application_id = ? ORDER BY created_at",
		appID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []models.AuditNote{}
	for rows.Next() {
		var note models.AuditNote
		var createdAt sql.NullString
		if err := rows.Scan(&note.ID, &note.ApplicationID, &note.OperatorID, &note.Content, &createdAt); err != nil {
			continue
		}
		note.CreatedAt = parseNullableTime(createdAt)
		result = append(result, note)
	}
	return result, nil
}

func queryExceptionLogs(appID string) ([]models.ExceptionLog, error) {
	rows, err := db.DB.Query(
		"SELECT id, application_id, type, reason, operator_id, created_at FROM exception_logs WHERE application_id = ? ORDER BY created_at DESC",
		appID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []models.ExceptionLog{}
	for rows.Next() {
		var ex models.ExceptionLog
		var createdAt sql.NullString
		if err := rows.Scan(&ex.ID, &ex.ApplicationID, &ex.Type, &ex.Reason, &ex.OperatorID, &createdAt); err != nil {
			continue
		}
		ex.CreatedAt = parseNullableTime(createdAt)
		result = append(result, ex)
	}
	return result, nil
}

func parseNullableTime(ns sql.NullString) *time.Time {
	if !ns.Valid {
		return nil
	}
	formats := []string{
		"2006-01-02 15:04:05-07:00",
		"2006-01-02T15:04:05Z07:00",
		"2006-01-02 15:04:05",
		"2006-01-02T15:04:05Z",
	}
	for _, f := range formats {
		t, err := time.Parse(f, ns.String)
		if err == nil {
			return &t
		}
	}
	return nil
}

func getApplicationByID(idStr string) (*models.Application, error) {
	var app models.Application
	var handlerID sql.NullInt64
	var deadline, createdAt, updatedAt sql.NullString
	err := db.DB.QueryRow(
		"SELECT id, applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at FROM applications WHERE id = ?",
		idStr,
	).Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt)
	if err != nil {
		return nil, err
	}
	if handlerID.Valid {
		hid := int(handlerID.Int64)
		app.CurrentHandlerID = &hid
	}
	app.Deadline = parseNullableTime(deadline)
	app.CreatedAt = parseNullableTime(createdAt)
	app.UpdatedAt = parseNullableTime(updatedAt)
	return &app, nil
}

func processSingleApplication(appID int, claims *models.Claims, req models.BatchProcessItem) models.BatchProcessResult {
	idStr := strconv.Itoa(appID)
	app, err := getApplicationByID(idStr)
	if err != nil {
		return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "申请不存在"}
	}

	if app.Version != req.Version {
		return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "版本冲突"}
	}

	var newStatus string
	var newHandlerID *int
	var exceptionType string
	var exceptionReason string
	var writeException bool

	switch app.Status {
	case "pending_dispatch":
		if claims.Role != "safety_supervisor" {
			return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "仅安检主管可接单"}
		}
		if req.Result == "missing_materials" {
			return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "待派发状态不可标记缺料"}
		}
		newStatus = "processing"
		newHandlerID = &claims.UserID

	case "processing":
		if claims.Role != "safety_supervisor" {
			return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "仅安检主管可处理"}
		}
		if app.CurrentHandlerID == nil || *app.CurrentHandlerID != claims.UserID {
			return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "非当前处理人"}
		}
		missing := checkEvidence(idStr, []string{"gas_opening", "document_verification"})

		if req.Result == "missing_materials" {
			newStatus = "returned"
			newHandlerID = nil
			writeException = true
			exceptionType = "missing_materials"
			if len(missing) > 0 {
				exceptionReason = "缺少凭证: "
				for i, m := range missing {
					if i > 0 {
						exceptionReason += ", "
					}
					exceptionReason += m
				}
			} else {
				exceptionReason = req.Notes
				if exceptionReason == "" {
					exceptionReason = "资料不全"
				}
			}
		} else {
			if len(missing) > 0 {
				return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: fmt.Sprintf("缺少凭证: %v", missing)}
			}
			if req.Result == "overdue" {
				newStatus = "overdue"
				writeException = true
				exceptionType = "overdue"
				exceptionReason = "处理超期"
			} else {
				newStatus = "pending_review"
			}
			newHandlerID = nil
		}

	case "pending_review":
		if claims.Role != "operations_manager" {
			return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "仅运营负责人可审核"}
		}
		missing := checkEvidence(idStr, []string{"gas_opening", "document_verification", "ignition_appointment"})

		if req.Result == "missing_materials" {
			newStatus = "returned"
			newHandlerID = nil
			writeException = true
			exceptionType = "missing_materials"
			if len(missing) > 0 {
				exceptionReason = "缺少凭证: "
				for i, m := range missing {
					if i > 0 {
						exceptionReason += ", "
					}
					exceptionReason += m
				}
			} else {
				exceptionReason = req.Notes
				if exceptionReason == "" {
					exceptionReason = "资料不全"
				}
			}
		} else {
			if len(missing) > 0 {
				return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: fmt.Sprintf("缺少凭证: %v", missing)}
			}
			if req.Result == "overdue" {
				newStatus = "overdue"
				writeException = true
				exceptionType = "overdue"
				exceptionReason = "处理超期"
			} else {
				newStatus = "closed"
			}
			newHandlerID = nil
		}

	default:
		return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: fmt.Sprintf("状态 %s 不可操作", app.Status)}
	}

	now := time.Now()
	_, err = db.DB.Exec(
		"UPDATE applications SET status = ?, current_handler_id = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
		newStatus, newHandlerID, now, idStr, req.Version,
	)
	if err != nil {
		return models.BatchProcessResult{ApplicationID: appID, Success: false, ErrorMessage: "更新失败"}
	}

	result := "normal"
	if req.Result != "" {
		result = req.Result
	}
	_, _ = db.DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		idStr, claims.UserID, req.Action, result, req.Notes, req.Version+1, now,
	)

	if writeException {
		reason := exceptionReason
		if reason == "" {
			reason = req.Notes
		}
		_, _ = db.DB.Exec(
			"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
			idStr, exceptionType, reason, claims.UserID, now,
		)
	}

	if result == "missing_materials" {
		return models.BatchProcessResult{ApplicationID: appID, Success: true, ErrorMessage: "已退回补正: " + exceptionReason}
	}

	return models.BatchProcessResult{ApplicationID: appID, Success: true}
}
