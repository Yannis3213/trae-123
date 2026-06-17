package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"trae-123-8/backend/internal/database"
	"trae-123-8/backend/internal/middleware"
	"trae-123-8/backend/internal/models"
)

func GetApplications(w http.ResponseWriter, r *http.Request) {
	statusFilter := r.URL.Query()["status"]

	query := `
		SELECT id, application_no, elder_name, elder_room_no, visitor_name, visitor_relation,
			visitor_phone, visit_date, visit_time_slot, status, application_type, business_line,
			evidence, exception_reason, correction_note, handled_completed, handled_at,
			created_by, created_by_name, handler_id, handler_name, reviewer_id, reviewer_name,
			due_date, warning_level, created_at, updated_at
		FROM visit_applications
	`
	var args []interface{}
	var conditions []string

	if len(statusFilter) > 0 {
		placeholders := strings.Repeat("?,", len(statusFilter))
		placeholders = placeholders[:len(placeholders)-1]
		conditions = append(conditions, fmt.Sprintf("status IN (%s)", placeholders))
		for _, s := range statusFilter {
			args = append(args, s)
		}
	}

	if len(conditions) > 0 {
		query += " WHERE " + strings.Join(conditions, " AND ")
	}

	query += " ORDER BY created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var applications []models.VisitApplication
	for rows.Next() {
		var app models.VisitApplication
		var handlerID, reviewerID sql.NullInt64
		var handlerName, reviewerName sql.NullString
		var handledCompletedInt int
		var handledAt sql.NullString

		err := rows.Scan(
			&app.ID, &app.ApplicationNo, &app.ElderName, &app.ElderRoomNo,
			&app.VisitorName, &app.VisitorRelation, &app.VisitorPhone,
			&app.VisitDate, &app.VisitTimeSlot, &app.Status, &app.ApplicationType,
			&app.BusinessLine, &app.Evidence, &app.ExceptionReason, &app.CorrectionNote,
			&handledCompletedInt, &handledAt,
			&app.CreatedBy, &app.CreatedByName, &handlerID, &handlerName,
			&reviewerID, &reviewerName, &app.DueDate, &app.WarningLevel,
			&app.CreatedAt, &app.UpdatedAt,
		)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		app.HandledCompleted = handledCompletedInt == 1
		if handledAt.Valid {
			ha := handledAt.String
			app.HandledAt = &ha
		}
		if handlerID.Valid {
			id := handlerID.Int64
			app.HandlerID = &id
			app.HandlerName = handlerName.String
		}
		if reviewerID.Valid {
			id := reviewerID.Int64
			app.ReviewerID = &id
			app.ReviewerName = reviewerName.String
		}

		applications = append(applications, app)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(applications)
}

func GetApplication(w http.ResponseWriter, r *http.Request) {
	claims := middleware.GetCurrentUser(r.Context())
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "Invalid application ID", http.StatusBadRequest)
		return
	}

	var app models.VisitApplication
	var handlerID, reviewerID sql.NullInt64
	var handlerName, reviewerName sql.NullString
	var handledCompletedInt int
	var handledAt sql.NullString

	err = database.DB.QueryRow(`
		SELECT id, application_no, elder_name, elder_room_no, visitor_name, visitor_relation,
			visitor_phone, visit_date, visit_time_slot, status, application_type, business_line,
			evidence, exception_reason, correction_note, handled_completed, handled_at,
			created_by, created_by_name, handler_id, handler_name, reviewer_id, reviewer_name,
			due_date, warning_level, created_at, updated_at
		FROM visit_applications WHERE id = ?
	`, id).Scan(
		&app.ID, &app.ApplicationNo, &app.ElderName, &app.ElderRoomNo,
		&app.VisitorName, &app.VisitorRelation, &app.VisitorPhone,
		&app.VisitDate, &app.VisitTimeSlot, &app.Status, &app.ApplicationType,
		&app.BusinessLine, &app.Evidence, &app.ExceptionReason, &app.CorrectionNote,
		&handledCompletedInt, &handledAt,
		&app.CreatedBy, &app.CreatedByName, &handlerID, &handlerName,
		&reviewerID, &reviewerName, &app.DueDate, &app.WarningLevel,
		&app.CreatedAt, &app.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			http.Error(w, "Application not found", http.StatusNotFound)
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	app.HandledCompleted = handledCompletedInt == 1
	if handledAt.Valid {
		ha := handledAt.String
		app.HandledAt = &ha
	}
	if handlerID.Valid {
		hid := handlerID.Int64
		app.HandlerID = &hid
		app.HandlerName = handlerName.String
	}
	if reviewerID.Valid {
		rid := reviewerID.Int64
		app.ReviewerID = &rid
		app.ReviewerName = reviewerName.String
	}

	_ = claims

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(app)
}

func CreateApplication(w http.ResponseWriter, r *http.Request) {
	claims := middleware.GetCurrentUser(r.Context())

	var app models.VisitApplication
	err := json.NewDecoder(r.Body).Decode(&app)
	if err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	appNo := fmt.Sprintf("TS%s%03d", time.Now().Format("200601"), time.Now().Unix()%1000)

	var userName string
	err = database.DB.QueryRow("SELECT name FROM users WHERE id = ?", claims.UserID).Scan(&userName)
	if err != nil {
		http.Error(w, "User not found", http.StatusInternalServerError)
		return
	}

	result, err := database.DB.Exec(`
		INSERT INTO visit_applications (
			application_no, elder_name, elder_room_no, visitor_name, visitor_relation,
			visitor_phone, visit_date, visit_time_slot, status, application_type,
			business_line, evidence, exception_reason, correction_note,
			handled_completed, handled_at, created_by, created_by_name,
			due_date, warning_level, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?, ?, ?)
	`,
		appNo, app.ElderName, app.ElderRoomNo, app.VisitorName, app.VisitorRelation,
		app.VisitorPhone, app.VisitDate, app.VisitTimeSlot, models.StatusDraft,
		app.ApplicationType, models.LineRegistration, app.Evidence, app.ExceptionReason,
		app.CorrectionNote, claims.UserID, userName,
		time.Now().AddDate(0, 0, 3).Format("2006-01-02"), models.WarningLevelLow,
		time.Now(), time.Now(),
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	id, _ := result.LastInsertId()
	app.ID = id
	app.ApplicationNo = appNo
	app.Status = models.StatusDraft
	app.BusinessLine = models.LineRegistration
	app.CreatedBy = claims.UserID
	app.CreatedByName = userName

	logOperation(id, claims.UserID, userName, claims.Role, "创建申请",
		"", models.StatusDraft, "探视申请登记完成", models.LineRegistration)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(app)
}

func UpdateApplicationStatus(w http.ResponseWriter, r *http.Request) {
	claims := middleware.GetCurrentUser(r.Context())
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "Invalid application ID", http.StatusBadRequest)
		return
	}

	var req models.UpdateStatusRequest
	err = json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	var currentStatus string
	var currentBusinessLine string
	var currentHandled int
	err = database.DB.QueryRow(
		"SELECT status, business_line, handled_completed FROM visit_applications WHERE id = ?", id,
	).Scan(&currentStatus, &currentBusinessLine, &currentHandled)
	if err != nil {
		http.Error(w, "Application not found", http.StatusNotFound)
		return
	}

	newStatus := string(req.Status)

	if newStatus == "archived" && currentHandled != 1 {
		http.Error(w, "归档前置约束未满足：该申请尚未办理完成，需先由审核主管完成审核办理", http.StatusForbidden)
		return
	}

	if !isValidTransition(currentStatus, newStatus, claims.Role) {
		http.Error(w, "无权执行该状态流转操作", http.StatusForbidden)
		return
	}

	newBusinessLine := getBusinessLineForStatus(req.Status)

	updateFields := []string{"status = ?", "business_line = ?", "updated_at = ?"}
	updateArgs := []interface{}{req.Status, newBusinessLine, time.Now()}

	if req.Evidence != "" {
		updateFields = append(updateFields, "evidence = ?")
		updateArgs = append(updateArgs, req.Evidence)
	}
	if req.CorrectionNote != "" {
		updateFields = append(updateFields, "correction_note = ?")
		updateArgs = append(updateArgs, req.CorrectionNote)
	}
	if req.ExceptionReason != "" {
		updateFields = append(updateFields, "exception_reason = ?")
		updateArgs = append(updateArgs, req.ExceptionReason)
	}

	userName := getUserName(claims.UserID)
	nowStr := time.Now().Format("2006-01-02 15:04:05")

	switch claims.Role {
	case models.RoleAuditor:
		updateFields = append(updateFields, "handler_id = ?", "handler_name = ?")
		updateArgs = append(updateArgs, claims.UserID, userName)

		if newStatus == "pending_review" && req.Handled != nil && *req.Handled {
			updateFields = append(updateFields, "handled_completed = 1", "handled_at = ?")
			updateArgs = append(updateArgs, nowStr)
		}
		if newStatus == "draft" {
			updateFields = append(updateFields, "handled_completed = 0", "handled_at = NULL")
		}

	case models.RoleReviewDirector:
		updateFields = append(updateFields, "reviewer_id = ?", "reviewer_name = ?")
		updateArgs = append(updateArgs, claims.UserID, userName)

	case models.RoleRegistrar:
		if newStatus == "pending_review" {
			updateFields = append(updateFields, "correction_note = ?", "handled_completed = 0", "handled_at = NULL")
			updateArgs = append(updateArgs, "")
		}
	}

	updateArgs = append(updateArgs, id)
	query := fmt.Sprintf("UPDATE visit_applications SET %s WHERE id = ?", strings.Join(updateFields, ", "))

	_, err = database.DB.Exec(query, updateArgs...)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	action := getActionName(currentStatus, newStatus, req.Handled)
	logOperation(id, claims.UserID, userName, claims.Role,
		action, models.ApplicationStatus(currentStatus), req.Status, req.Remark, newBusinessLine)

	app, err := getApplicationByID(id)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	stats := getStatistics()
	logs := getApplicationLogs(id)

	var latestLog models.OperationLog
	if len(logs) > 0 {
		latestLog = logs[0]
	}

	response := models.UpdateStatusResponse{
		Application: app,
		Statistics:  stats,
		Logs:        logs,
		LatestLog:   latestLog,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(response)
}

func GetApplicationLogs(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "Invalid application ID", http.StatusBadRequest)
		return
	}

	rows, err := database.DB.Query(`
		SELECT id, application_id, operator_id, operator_name, operator_role,
			action, old_status, new_status, remark, business_line, created_at
		FROM operation_logs WHERE application_id = ? ORDER BY created_at DESC
	`, id)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var logs []models.OperationLog
	for rows.Next() {
		var log models.OperationLog
		err := rows.Scan(
			&log.ID, &log.ApplicationID, &log.OperatorID, &log.OperatorName,
			&log.OperatorRole, &log.Action, &log.OldStatus, &log.NewStatus,
			&log.Remark, &log.BusinessLine, &log.CreatedAt,
		)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		logs = append(logs, log)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(logs)
}

func GetStatistics(w http.ResponseWriter, r *http.Request) {
	var stats models.Statistics

	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications").Scan(&stats.Total)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusDraft).Scan(&stats.Draft)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusPendingReview).Scan(&stats.PendingReview)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ? AND handled_completed = 0", models.StatusPendingReview).Scan(&stats.PendingHandle)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ? AND handled_completed = 1", models.StatusPendingReview).Scan(&stats.PendingArchive)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusArchived).Scan(&stats.Archived)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stats)
}

func GetMonthlyQueue(w http.ResponseWriter, r *http.Request) {
	rows, err := database.DB.Query(`
		SELECT 
			va.id, va.id, va.application_no, va.elder_name, va.status,
			CASE 
				WHEN va.status = 'draft' THEN va.created_by_name
				WHEN va.status = 'pending_review' AND va.handled_completed = 0 THEN COALESCE(va.handler_name, '待分配审核主管')
				WHEN va.status = 'pending_review' AND va.handled_completed = 1 THEN '待复核负责人归档'
				WHEN va.status = 'archived' THEN va.reviewer_name
			END as responsible_person,
			CASE 
				WHEN va.status = 'draft' THEN 'registrar'
				WHEN va.status = 'pending_review' AND va.handled_completed = 0 THEN 'auditor'
				WHEN va.status = 'pending_review' AND va.handled_completed = 1 THEN 'review_director'
				WHEN va.status = 'archived' THEN 'review_director'
			END as responsible_role,
			va.due_date, va.warning_level, va.application_type
		FROM visit_applications va
		WHERE va.status != 'archived'
		ORDER BY 
			CASE va.warning_level 
				WHEN 'high' THEN 1 
				WHEN 'medium' THEN 2 
				ELSE 3 
			END,
			va.due_date ASC
	`)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var queue []models.MonthlyQueueItem
	for rows.Next() {
		var item models.MonthlyQueueItem
		var queueID int64
		err := rows.Scan(
			&queueID, &item.ApplicationID, &item.ApplicationNo, &item.ElderName,
			&item.Status, &item.ResponsiblePerson, &item.ResponsibleRole,
			&item.DueDate, &item.WarningLevel, &item.ApplicationType,
		)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		item.ID = queueID
		queue = append(queue, item)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(queue)
}

func isValidTransition(currentStatus, newStatus string, role models.Role) bool {
	transitions := map[string]map[string][]models.Role{
		"draft": {
			"pending_review": {models.RoleRegistrar},
		},
		"pending_review": {
			"draft":          {models.RoleAuditor},
			"pending_review": {models.RoleAuditor},
			"archived":       {models.RoleReviewDirector},
		},
		"archived": {},
	}

	allowedRoles, ok := transitions[currentStatus][newStatus]
	if !ok {
		return false
	}

	for _, r := range allowedRoles {
		if r == role {
			return true
		}
	}
	return false
}

func getBusinessLineForStatus(status models.ApplicationStatus) models.BusinessLine {
	switch status {
	case models.StatusDraft:
		return models.LineRegistration
	case models.StatusPendingReview:
		return models.LineVerification
	case models.StatusArchived:
		return models.LineReview
	default:
		return models.LineRegistration
	}
}

func getActionName(oldStatus, newStatus string, handled *bool) string {
	if oldStatus == "draft" && newStatus == "pending_review" {
		return "提交审核"
	}
	if oldStatus == "pending_review" && newStatus == "draft" {
		return "退回补正"
	}
	if oldStatus == "pending_review" && newStatus == "archived" {
		return "复核归档"
	}
	if oldStatus == "pending_review" && newStatus == "pending_review" {
		if handled != nil && *handled {
			return "审核办理完成"
		}
		return "审核办理"
	}
	return "更新状态"
}

func getUserName(userID int64) string {
	var name string
	database.DB.QueryRow("SELECT name FROM users WHERE id = ?", userID).Scan(&name)
	return name
}

func logOperation(appID, operatorID int64, operatorName string, operatorRole models.Role,
	action string, oldStatus, newStatus models.ApplicationStatus, remark string, businessLine models.BusinessLine) {
	database.DB.Exec(`
		INSERT INTO operation_logs (
			application_id, operator_id, operator_name, operator_role,
			action, old_status, new_status, remark, business_line, created_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, appID, operatorID, operatorName, operatorRole, action, oldStatus, newStatus, remark, businessLine, time.Now())
}

func getApplicationByID(id int64) (models.VisitApplication, error) {
	var app models.VisitApplication
	var handlerID, reviewerID sql.NullInt64
	var handlerName, reviewerName sql.NullString
	var handledCompletedInt int
	var handledAt sql.NullString

	err := database.DB.QueryRow(`
		SELECT id, application_no, elder_name, elder_room_no, visitor_name, visitor_relation,
			visitor_phone, visit_date, visit_time_slot, status, application_type, business_line,
			evidence, exception_reason, correction_note, handled_completed, handled_at,
			created_by, created_by_name, handler_id, handler_name, reviewer_id, reviewer_name,
			due_date, warning_level, created_at, updated_at
		FROM visit_applications WHERE id = ?
	`, id).Scan(
		&app.ID, &app.ApplicationNo, &app.ElderName, &app.ElderRoomNo,
		&app.VisitorName, &app.VisitorRelation, &app.VisitorPhone,
		&app.VisitDate, &app.VisitTimeSlot, &app.Status, &app.ApplicationType,
		&app.BusinessLine, &app.Evidence, &app.ExceptionReason, &app.CorrectionNote,
		&handledCompletedInt, &handledAt,
		&app.CreatedBy, &app.CreatedByName, &handlerID, &handlerName,
		&reviewerID, &reviewerName, &app.DueDate, &app.WarningLevel,
		&app.CreatedAt, &app.UpdatedAt,
	)
	if err != nil {
		return app, err
	}

	app.HandledCompleted = handledCompletedInt == 1
	if handledAt.Valid {
		ha := handledAt.String
		app.HandledAt = &ha
	}
	if handlerID.Valid {
		hid := handlerID.Int64
		app.HandlerID = &hid
		app.HandlerName = handlerName.String
	}
	if reviewerID.Valid {
		rid := reviewerID.Int64
		app.ReviewerID = &rid
		app.ReviewerName = reviewerName.String
	}

	return app, nil
}

func getStatistics() models.Statistics {
	var stats models.Statistics

	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications").Scan(&stats.Total)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusDraft).Scan(&stats.Draft)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusPendingReview).Scan(&stats.PendingReview)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ? AND handled_completed = 0", models.StatusPendingReview).Scan(&stats.PendingHandle)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ? AND handled_completed = 1", models.StatusPendingReview).Scan(&stats.PendingArchive)
	database.DB.QueryRow("SELECT COUNT(*) FROM visit_applications WHERE status = ?", models.StatusArchived).Scan(&stats.Archived)

	return stats
}

func getApplicationLogs(id int64) []models.OperationLog {
	rows, err := database.DB.Query(`
		SELECT id, application_id, operator_id, operator_name, operator_role,
			action, old_status, new_status, remark, business_line, created_at
		FROM operation_logs WHERE application_id = ? ORDER BY created_at DESC
	`, id)
	if err != nil {
		return []models.OperationLog{}
	}
	defer rows.Close()

	var logs []models.OperationLog
	for rows.Next() {
		var log models.OperationLog
		err := rows.Scan(
			&log.ID, &log.ApplicationID, &log.OperatorID, &log.OperatorName,
			&log.OperatorRole, &log.Action, &log.OldStatus, &log.NewStatus,
			&log.Remark, &log.BusinessLine, &log.CreatedAt,
		)
		if err != nil {
			continue
		}
		logs = append(logs, log)
	}
	return logs
}
