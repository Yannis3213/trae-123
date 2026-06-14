package handlers

import (
	"backend/middleware"
	"backend/models"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type CreateBillingChangeRequest struct {
	StationName   string           `json:"station_name"`
	ChargerNo     string           `json:"charger_no"`
	ChangeType    string           `json:"change_type"`
	OldRate       float64          `json:"old_rate"`
	NewRate       float64          `json:"new_rate"`
	EffectiveDate string           `json:"effective_date"`
	Reason        string           `json:"reason"`
	Remarks       string           `json:"remarks,omitempty"`
	VerifyDays    int              `json:"verify_days"`
	ReviewDays    int              `json:"review_days"`
	Attachments   []AttachmentInput `json:"attachments,omitempty"`
}

type AttachmentInput struct {
	FileName     string `json:"file_name"`
	FileType     string `json:"file_type"`
	FileSize     int64  `json:"file_size"`
	EvidenceType string `json:"evidence_type"`
	Description  string `json:"description"`
}

type VerifyRequest struct {
	Pass       bool     `json:"pass"`
	Comments   string   `json:"comments"`
	Version    int      `json:"version"`
	Evidence   []string `json:"evidence,omitempty"`
}

type ReviewRequest struct {
	Pass     bool   `json:"pass"`
	Comments string `json:"comments"`
	Version  int    `json:"version"`
}

type ReturnRequest struct {
	Comments string `json:"comments"`
	Version  int    `json:"version"`
}

type BatchRequest struct {
	IDs        []string        `json:"ids"`
	Pass       bool            `json:"pass"`
	Comments   string          `json:"comments"`
	VersionMap map[string]int  `json:"version_map,omitempty"`
}

func getUserName(userID string) string {
	var name string
	_ = models.DB.QueryRow("SELECT name FROM users WHERE id = ?", userID).Scan(&name)
	return name
}

func getUserByRole(role string) (string, string) {
	var id, name string
	_ = models.DB.QueryRow("SELECT id, name FROM users WHERE role = ? LIMIT 1", role).Scan(&id, &name)
	return id, name
}

func ListBillingChanges(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	status := r.URL.Query().Get("status")
	station := r.URL.Query().Get("station")
	urgency := r.URL.Query().Get("urgency")
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))

	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 10
	}

	query := `
		SELECT bc.id, bc.order_no, bc.station_name, bc.charger_no, bc.change_type,
		       bc.old_rate, bc.new_rate, bc.effective_date, bc.reason, bc.status,
		       bc.current_handler, bc.current_handler_role, bc.created_by,
		       bc.created_at, bc.updated_at, bc.verify_deadline, bc.review_deadline,
		       bc.version, bc.is_expired, bc.is_overdue, COALESCE(bc.expiration_warning, ''),
		       COALESCE(bc.exception_reason, ''), COALESCE(bc.exception_code, ''), COALESCE(bc.remarks, '')
		FROM billing_changes bc
		WHERE 1=1
	`
	var args []interface{}

	if userRole != "auditor" {
		query += " AND (bc.current_handler = ? OR bc.created_by = ?)"
		args = append(args, userID, userID)
	}

	if status != "" {
		statuses := strings.Split(status, ",")
		placeholders := strings.Repeat("?,", len(statuses))
		placeholders = strings.TrimSuffix(placeholders, ",")
		query += fmt.Sprintf(" AND bc.status IN (%s)", placeholders)
		for _, s := range statuses {
			args = append(args, s)
		}
	}

	if station != "" {
		query += " AND bc.station_name LIKE ?"
		args = append(args, "%"+station+"%")
	}

	now := time.Now()
	if urgency == "expired" {
		query += " AND (bc.verify_deadline < ? OR bc.review_deadline < ?)"
		args = append(args, now, now)
	} else if urgency == "soon" {
		soon := now.AddDate(0, 0, 2)
		query += " AND ((bc.verify_deadline >= ? AND bc.verify_deadline <= ?) OR (bc.review_deadline >= ? AND bc.review_deadline <= ?))"
		args = append(args, now, soon, now, soon)
	} else if urgency == "normal" {
		normal := now.AddDate(0, 0, 2)
		query += " AND bc.verify_deadline > ? AND bc.review_deadline > ?"
		args = append(args, normal, normal)
	}

	countQuery := "SELECT COUNT(*) FROM (" + query + ") AS t"
	var total int
	_ = models.DB.QueryRow(countQuery, args...).Scan(&total)

	query += " ORDER BY bc.created_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, (page-1)*pageSize)

	rows, err := models.DB.Query(query, args...)
	if err != nil {
		http.Error(w, `{"error":"failed to query billing changes"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	items := make([]models.BillingChange, 0)
	for rows.Next() {
		var bc models.BillingChange
		err := rows.Scan(
			&bc.ID, &bc.OrderNo, &bc.StationName, &bc.ChargerNo, &bc.ChangeType,
			&bc.OldRate, &bc.NewRate, &bc.EffectiveDate, &bc.Reason, &bc.Status,
			&bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.CreatedBy,
			&bc.CreatedAt, &bc.UpdatedAt, &bc.VerifyDeadline, &bc.ReviewDeadline,
			&bc.Version, &bc.IsExpired, &bc.IsOverdue, &bc.ExpirationWarning,
			&bc.ExceptionReason, &bc.ExceptionCode, &bc.Remarks,
		)
		if err != nil {
			continue
		}
		bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
		bc.CreatedByName = getUserName(bc.CreatedBy)

		if bc.Status == models.StatusToVerify && bc.VerifyDeadline.Before(now) {
			bc.IsOverdue = true
			bc.ExpirationWarning = "核验已逾期"
		} else if bc.Status == models.StatusToReview && bc.ReviewDeadline.Before(now) {
			bc.IsOverdue = true
			bc.ExpirationWarning = "复核已逾期"
		} else if bc.Status == models.StatusToVerify && bc.VerifyDeadline.Before(now.AddDate(0, 0, 1)) {
			bc.ExpirationWarning = "核验即将到期"
		} else if bc.Status == models.StatusToReview && bc.ReviewDeadline.Before(now.AddDate(0, 0, 1)) {
			bc.ExpirationWarning = "复核即将到期"
		}

		items = append(items, bc)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"items": items,
		"total": total,
		"page":  page,
		"size":  pageSize,
	})
}

func CreateBillingChange(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	if userRole != string(models.RoleStationAttendant) {
		http.Error(w, `{"error":"only station attendant can create billing change"}`, http.StatusForbidden)
		return
	}

	var req CreateBillingChangeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if req.VerifyDays <= 0 {
		req.VerifyDays = 3
	}
	if req.ReviewDays <= 0 {
		req.ReviewDays = 7
	}

	maintenanceID, _ := getUserByRole(string(models.RoleMaintenanceEng))

	now := time.Now()
	bc := models.BillingChange{
		ID:                 uuid.NewString(),
		OrderNo:            fmt.Sprintf("BC-%d-%d", now.Year(), now.UnixNano()),
		StationName:        req.StationName,
		ChargerNo:          req.ChargerNo,
		ChangeType:         req.ChangeType,
		OldRate:            req.OldRate,
		NewRate:            req.NewRate,
		EffectiveDate:      req.EffectiveDate,
		Reason:             req.Reason,
		Status:             models.StatusToVerify,
		CurrentHandler:     maintenanceID,
		CurrentHandlerRole: models.RoleMaintenanceEng,
		CreatedBy:          userID,
		CreatedAt:          now,
		UpdatedAt:          now,
		VerifyDeadline:     now.AddDate(0, 0, req.VerifyDays),
		ReviewDeadline:     now.AddDate(0, 0, req.VerifyDays+req.ReviewDays),
		Version:            1,
		Remarks:            req.Remarks,
	}

	tx, err := models.DB.Begin()
	if err != nil {
		http.Error(w, `{"error":"failed to start transaction"}`, http.StatusInternalServerError)
		return
	}

	_, err = tx.Exec(`
		INSERT INTO billing_changes (
			id, order_no, station_name, charger_no, change_type, old_rate, new_rate,
			effective_date, reason, status, current_handler, current_handler_role,
			created_by, created_at, updated_at, verify_deadline, review_deadline, version, remarks
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, bc.ID, bc.OrderNo, bc.StationName, bc.ChargerNo, bc.ChangeType, bc.OldRate, bc.NewRate,
		bc.EffectiveDate, bc.Reason, bc.Status, bc.CurrentHandler, bc.CurrentHandlerRole,
		bc.CreatedBy, bc.CreatedAt, bc.UpdatedAt, bc.VerifyDeadline, bc.ReviewDeadline, bc.Version, bc.Remarks)
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create billing change"}`, http.StatusInternalServerError)
		return
	}

	_, err = tx.Exec(`
		INSERT INTO audit_trails (
			id, billing_change_id, action, status, operator, operator_role, operated_at, remarks
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bc.ID, "create", bc.Status, userID, userRole, now, "创建计费变更单")
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create audit trail"}`, http.StatusInternalServerError)
		return
	}

	_, err = tx.Exec(`
		INSERT INTO audit_trails (
			id, billing_change_id, action, status, operator, operator_role, operated_at, remarks
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bc.ID, "submit_to_verify", models.StatusToVerify, userID, userRole, now, "提交核验")
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create audit trail"}`, http.StatusInternalServerError)
		return
	}

	for _, att := range req.Attachments {
		_, err = tx.Exec(`
			INSERT INTO attachments (
				id, billing_change_id, file_name, file_type, file_size, evidence_type,
				uploaded_by, uploaded_at, description
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), bc.ID, att.FileName, att.FileType, att.FileSize, att.EvidenceType,
			userID, now, att.Description)
		if err != nil {
			tx.Rollback()
			http.Error(w, `{"error":"failed to save attachment"}`, http.StatusInternalServerError)
			return
		}
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, `{"error":"failed to commit transaction"}`, http.StatusInternalServerError)
		return
	}

	bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
	bc.CreatedByName = getUserName(bc.CreatedBy)

	attachments := make([]models.Attachment, 0)
	attachRows, _ := models.DB.Query(`
		SELECT id, billing_change_id, file_name, file_type, file_size, evidence_type,
		       uploaded_by, uploaded_at, COALESCE(description, '')
		FROM attachments WHERE billing_change_id = ? ORDER BY uploaded_at ASC
	`, bc.ID)
	if attachRows != nil {
		for attachRows.Next() {
			var a models.Attachment
			_ = attachRows.Scan(&a.ID, &a.BillingChangeID, &a.FileName, &a.FileType,
				&a.FileSize, &a.EvidenceType, &a.UploadedBy, &a.UploadedAt, &a.Description)
			a.UploadedByName = getUserName(a.UploadedBy)
			a.EvidenceTypeDisplay = getEvidenceDisplayName(a.EvidenceType)
			attachments = append(attachments, a)
		}
		attachRows.Close()
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":       true,
		"billing_change": bc,
		"attachments":   attachments,
	})
}

func GetBillingChange(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT bc.id, bc.order_no, bc.station_name, bc.charger_no, bc.change_type,
		       bc.old_rate, bc.new_rate, bc.effective_date, bc.reason, bc.status,
		       bc.current_handler, bc.current_handler_role, bc.created_by,
		       bc.created_at, bc.updated_at, bc.verify_deadline, bc.review_deadline,
		       bc.version, bc.is_expired, bc.is_overdue, COALESCE(bc.expiration_warning, ''),
		       COALESCE(bc.exception_reason, ''), COALESCE(bc.exception_code, ''), COALESCE(bc.remarks, '')
		FROM billing_changes bc
		WHERE bc.id = ?
	`, id).Scan(
		&bc.ID, &bc.OrderNo, &bc.StationName, &bc.ChargerNo, &bc.ChangeType,
		&bc.OldRate, &bc.NewRate, &bc.EffectiveDate, &bc.Reason, &bc.Status,
		&bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.CreatedBy,
		&bc.CreatedAt, &bc.UpdatedAt, &bc.VerifyDeadline, &bc.ReviewDeadline,
		&bc.Version, &bc.IsExpired, &bc.IsOverdue, &bc.ExpirationWarning,
		&bc.ExceptionReason, &bc.ExceptionCode, &bc.Remarks,
	)
	if err != nil {
		http.Error(w, `{"error":"billing change not found"}`, http.StatusNotFound)
		return
	}

	bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
	bc.CreatedByName = getUserName(bc.CreatedBy)

	now := time.Now()
	if bc.Status == models.StatusToVerify && bc.VerifyDeadline.Before(now) {
		bc.IsOverdue = true
		bc.ExpirationWarning = "核验已逾期"
	} else if bc.Status == models.StatusToReview && bc.ReviewDeadline.Before(now) {
		bc.IsOverdue = true
		bc.ExpirationWarning = "复核已逾期"
	}

	attachRows, _ := models.DB.Query(`
		SELECT id, file_name, file_type, file_size, evidence_type, uploaded_by, uploaded_at, description
		FROM attachments WHERE billing_change_id = ?
	`, id)
	var attachments []models.Attachment
	for attachRows.Next() {
		var a models.Attachment
		attachRows.Scan(&a.ID, &a.FileName, &a.FileType, &a.FileSize, &a.EvidenceType, &a.UploadedBy, &a.UploadedAt, &a.Description)
		a.UploadedByName = getUserName(a.UploadedBy)
		a.EvidenceTypeDisplay = getEvidenceDisplayName(a.EvidenceType)
		attachments = append(attachments, a)
	}
	attachRows.Close()

	recordRows, _ := models.DB.Query(`
		SELECT id, action, from_status, to_status, operator, operator_role, processed_at, comments, version, processing_time_seconds
		FROM processing_records WHERE billing_change_id = ? ORDER BY processed_at DESC
	`, id)
	var records []models.ProcessingRecord
	for recordRows.Next() {
		var pr models.ProcessingRecord
		recordRows.Scan(&pr.ID, &pr.Action, &pr.FromStatus, &pr.ToStatus, &pr.Operator, &pr.OperatorRole, &pr.ProcessedAt, &pr.Comments, &pr.Version, &pr.ProcessingTime)
		pr.OperatorName = getUserName(pr.Operator)
		records = append(records, pr)
	}
	recordRows.Close()

	auditRows, _ := models.DB.Query(`
		SELECT id, action, status, operator, operator_role, operated_at, remarks, COALESCE(ip_address, '')
		FROM audit_trails WHERE billing_change_id = ? ORDER BY operated_at ASC
	`, id)
	var audits []models.AuditTrail
	for auditRows.Next() {
		var a models.AuditTrail
		_ = auditRows.Scan(&a.ID, &a.Action, &a.Status, &a.Operator, &a.OperatorRole, &a.OperatedAt, &a.Remarks, &a.IpAddress)
		a.OperatorName = getUserName(a.Operator)
		audits = append(audits, a)
	}
	auditRows.Close()

	exceptionRows, _ := models.DB.Query(`
		SELECT id, exception_type, exception_code, description, status, reported_by, reported_at, resolution, resolved_at, is_resolved
		FROM exception_reasons WHERE billing_change_id = ? ORDER BY reported_at DESC
	`, id)
	var exceptions []models.ExceptionReason
	for exceptionRows.Next() {
		var er models.ExceptionReason
		exceptionRows.Scan(&er.ID, &er.ExceptionType, &er.ExceptionCode, &er.Description, &er.Status, &er.ReportedBy, &er.ReportedAt, &er.Resolution, &er.ResolvedAt, &er.IsResolved)
		er.ReportedByName = getUserName(er.ReportedBy)
		exceptions = append(exceptions, er)
	}
	exceptionRows.Close()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"billing_change":     bc,
		"attachments":        attachments,
		"audit_trails":       audits,
		"processing_records": records,
		"exception_reasons":  exceptions,
	})
}
