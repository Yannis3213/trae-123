package handlers

import (
	"net/http"
	"strconv"
	"time"

	"library-il-system/internal/db"
	"library-il-system/internal/middleware"
	"library-il-system/internal/models"

	"github.com/labstack/echo/v4"
)

func ListRecords(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	rows, err := db.GetDB().Query(`
		SELECT pr.id, pr.application_id, pr.operator_id, u.name as operator_name,
		       pr.action, pr.from_status, pr.to_status,
		       pr.from_phase, pr.to_phase,
		       pr.remark, pr.created_at
		FROM process_records pr
		LEFT JOIN users u ON pr.operator_id = u.id
		WHERE pr.application_id = ?
		ORDER BY pr.created_at DESC
	`, appID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	records := []models.ProcessRecord{}
	for rows.Next() {
		var r models.ProcessRecord
		if err := rows.Scan(&r.ID, &r.ApplicationID, &r.OperatorID, &r.OperatorName,
			&r.Action, &r.FromStatus, &r.ToStatus,
			&r.FromPhase, &r.ToPhase,
			&r.Remark, &r.CreatedAt); err != nil {
			continue
		}
		records = append(records, r)
	}

	return c.JSON(http.StatusOK, records)
}

func AddRecord(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	app, err := getAppByID(appID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	var req struct {
		Remark string `json:"remark"`
	}
	c.Bind(&req)

	currentStatus, currentPhase := getCurrentStatusAndPhase(appID)
	addProcessRecordWithPhase(appID, userID, userName, "note",
		currentStatus, currentStatus, currentPhase, currentPhase, req.Remark)

	return c.JSON(http.StatusCreated, map[string]string{"message": "添加成功"})
}

func ListAttachments(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	rows, err := db.GetDB().Query(`
		SELECT a.id, a.application_id, a.file_name, a.file_type, a.file_size,
		       a.evidence_type, a.description,
		       a.uploaded_by, u.name as uploaded_by_name, a.created_at
		FROM attachments a
		LEFT JOIN users u ON a.uploaded_by = u.id
		WHERE a.application_id = ?
		ORDER BY a.created_at DESC
	`, appID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	attachments := []models.Attachment{}
	for rows.Next() {
		var a models.Attachment
		if err := rows.Scan(&a.ID, &a.ApplicationID, &a.FileName, &a.FileType,
			&a.FileSize, &a.EvidenceType, &a.Description,
			&a.UploadedBy, &a.UploadedByName, &a.CreatedAt); err != nil {
			continue
		}
		attachments = append(attachments, a)
	}

	return c.JSON(http.StatusOK, attachments)
}

func UploadAttachment(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	app, err := getAppByID(appID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	currentStatus, currentPhase := getCurrentStatusAndPhase(appID)

	file, err := c.FormFile("file")
	if err != nil {
		var req struct {
			FileName     string `json:"file_name"`
			FileType     string `json:"file_type"`
			EvidenceType string `json:"evidence_type"`
			Description  string `json:"description"`
		}
		if err := c.Bind(&req); err != nil || req.FileName == "" {
			return c.JSON(http.StatusBadRequest, map[string]string{"error": "请提供文件名或上传文件"})
		}

		evidenceType := req.EvidenceType
		if evidenceType == "" {
			evidenceType = "document"
		}

		_, err := db.GetDB().Exec(`
			INSERT INTO attachments (application_id, file_name, file_type, file_size,
				evidence_type, description, uploaded_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, appID, req.FileName, req.FileType, 0, evidenceType, req.Description, userID, time.Now())
		if err != nil {
			return c.JSON(http.StatusInternalServerError, map[string]string{"error": "添加失败"})
		}

		remark := "添加附件: " + req.FileName
		if req.Description != "" {
			remark += " (" + req.Description + ")"
		}
		addProcessRecordWithPhase(appID, userID, userName, "upload",
			currentStatus, currentStatus, currentPhase, currentPhase, remark)

		return c.JSON(http.StatusCreated, map[string]string{"message": "添加成功"})
	}

	evidenceType := c.FormValue("evidence_type")
	if evidenceType == "" {
		evidenceType = "document"
	}
	description := c.FormValue("description")

	_, err = db.GetDB().Exec(`
		INSERT INTO attachments (application_id, file_name, file_type, file_size,
			evidence_type, description, uploaded_by, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, appID, file.Filename, file.Header.Get("Content-Type"), file.Size,
		evidenceType, description, userID, time.Now())
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "上传失败"})
	}

	remark := "上传附件: " + file.Filename
	if description != "" {
		remark += " (" + description + ")"
	}
	addProcessRecordWithPhase(appID, userID, userName, "upload",
		currentStatus, currentStatus, currentPhase, currentPhase, remark)

	return c.JSON(http.StatusCreated, map[string]string{"message": "上传成功"})
}

func ListAuditNotes(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	rows, err := db.GetDB().Query(`
		SELECT an.id, an.application_id, an.operator_id, u.name as operator_name,
		       an.note_type, an.content, an.created_at
		FROM audit_notes an
		LEFT JOIN users u ON an.operator_id = u.id
		WHERE an.application_id = ?
		ORDER BY an.created_at DESC
	`, appID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	notes := []models.AuditNote{}
	for rows.Next() {
		var n models.AuditNote
		if err := rows.Scan(&n.ID, &n.ApplicationID, &n.OperatorID, &n.OperatorName,
			&n.NoteType, &n.Content, &n.CreatedAt); err != nil {
			continue
		}
		notes = append(notes, n)
	}

	return c.JSON(http.StatusOK, notes)
}

func AddAuditNote(c echo.Context) error {
	appID, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	var req struct {
		NoteType string `json:"note_type"`
		Content  string `json:"content"`
	}
	c.Bind(&req)

	if req.Content == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "备注内容不能为空"})
	}

	addAuditNote(appID, userID, userName, req.NoteType, req.Content)

	return c.JSON(http.StatusCreated, map[string]string{"message": "添加成功"})
}
