package handlers

import (
	"database/sql"
	"encoding/csv"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"

	"coldchain-inspection/db"
	"coldchain-inspection/models"
)

const (
	StatusPending    = "待提交"
	StatusReturned   = "已退回"
	StatusResubmit   = "重新提交"

	StageTodo      = "待办理"
	StageProcessed = "已办理"
	StageReviewed  = "已复核"
	StageArchived  = "已归档"

	RoleClerk     = "store_clerk"
	RolePharma    = "pharmacist"
	RoleManager   = "regional_manager"
	RoleInspector = "inspector"
)

func getFormStage(formID string) string {
	return getFormStageByDB(db.DB, formID)
}

func getFormStageTx(tx *sql.Tx, formID string) string {
	return getFormStageByDB(tx, formID)
}

type queryable interface {
	QueryRow(query string, args ...interface{}) *sql.Row
}

func getFormStageByDB(q queryable, formID string) string {
	var hasArchived, hasReviewed, hasProcessed int
	q.QueryRow(`SELECT COUNT(*) FROM process_records WHERE form_id=? AND action='归档'`, formID).Scan(&hasArchived)
	if hasArchived > 0 {
		return StageArchived
	}
	q.QueryRow(`SELECT COUNT(*) FROM process_records WHERE form_id=? AND action='复核'`, formID).Scan(&hasReviewed)
	if hasReviewed > 0 {
		return StageReviewed
	}
	q.QueryRow(`SELECT COUNT(*) FROM process_records WHERE form_id=? AND action='办理'`, formID).Scan(&hasProcessed)
	if hasProcessed > 0 {
		return StageProcessed
	}
	return StageTodo
}

func isActionAllowed(formID, action string) bool {
	stage := getFormStage(formID)
	switch action {
	case "办理":
		return stage == StageTodo
	case "复核":
		return stage == StageProcessed
	case "归档":
		return stage == StageReviewed
	default:
		return true
	}
}

func userNameByID(id string) string {
	var name string
	db.DB.QueryRow(`SELECT name FROM users WHERE id=? OR username=?`, id, id).Scan(&name)
	if name == "" {
		name = id
	}
	return name
}

func ListForms(c echo.Context) error {
	status := c.QueryParam("status")
	store := c.QueryParam("store")
	isOverdue := c.QueryParam("is_overdue")
	isAbnormal := c.QueryParam("is_abnormal")
	role := userRoleFromContext(c)
	userID := userIDFromContext(c)

	query := `SELECT f.id, COALESCE(f.batch_no,''), f.form_no, f.store, f.inspection_date, f.drug_name, f.drug_batch,
		f.temperature, COALESCE(f.humidity,0), f.status, f.current_handler, COALESCE(f.next_handler,''),
		f.is_overdue, f.is_abnormal, COALESCE(f.abnormal_reason,''), COALESCE(f.exception_note,''),
		COALESCE(f.import_batch_id,''), f.created_at, f.updated_at, COALESCE(f.deadline_at,''),
		COALESCE(u1.name,''), COALESCE(u2.name,'')
		FROM coldchain_forms f
		LEFT JOIN users u1 ON f.current_handler = u1.username
		LEFT JOIN users u2 ON f.next_handler = u2.username
		WHERE 1=1`
	args := []interface{}{}

	if role == RoleClerk {
		query += " AND (f.current_handler=? OR f.store IN (SELECT store FROM users WHERE username=?))"
		args = append(args, userID, userID)
	} else if role == RolePharma {
		query += " AND (f.current_handler=? OR f.next_handler=? OR f.store IN (SELECT store FROM users WHERE username=?))"
		args = append(args, userID, userID, userID)
	} else if role == RoleManager {
		query += " AND (f.current_handler=? OR f.next_handler=?)"
		args = append(args, userID, userID)
	}

	if status != "" {
		query += " AND f.status=?"
		args = append(args, status)
	}
	if store != "" {
		query += " AND f.store=?"
		args = append(args, store)
	}
	if isOverdue != "" {
		query += " AND f.is_overdue=?"
		v, _ := strconv.Atoi(isOverdue)
		args = append(args, v)
	}
	if isAbnormal != "" {
		query += " AND f.is_abnormal=?"
		v, _ := strconv.Atoi(isAbnormal)
		args = append(args, v)
	}

	query += " ORDER BY f.updated_at DESC LIMIT 200"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	defer rows.Close()

	forms := []map[string]interface{}{}
	for rows.Next() {
		var f models.ColdchainForm
		var handlerName, nextHandlerName string
		err := rows.Scan(&f.ID, &f.BatchNo, &f.FormNo, &f.Store, &f.InspectionDate,
			&f.DrugName, &f.DrugBatch, &f.Temperature, &f.Humidity, &f.Status,
			&f.CurrentHandler, &f.NextHandler, &f.IsOverdue, &f.IsAbnormal,
			&f.AbnormalReason, &f.ExceptionNote, &f.ImportBatchID, &f.CreatedAt,
			&f.UpdatedAt, &f.DeadlineAt, &handlerName, &nextHandlerName)
		if err != nil {
			continue
		}
		f.CurrentHandlerName = handlerName
		f.NextHandlerName = nextHandlerName
		stage := getFormStage(f.ID)
		forms = append(forms, map[string]interface{}{
			"id":                    f.ID,
			"batch_no":              f.BatchNo,
			"form_no":               f.FormNo,
			"store":                 f.Store,
			"inspection_date":       f.InspectionDate,
			"drug_name":             f.DrugName,
			"drug_batch":            f.DrugBatch,
			"temperature":           f.Temperature,
			"humidity":              f.Humidity,
			"status":                f.Status,
			"stage":                 stage,
			"current_handler":       f.CurrentHandler,
			"current_handler_name":  f.CurrentHandlerName,
			"next_handler":          f.NextHandler,
			"next_handler_name":     f.NextHandlerName,
			"is_overdue":            f.IsOverdue,
			"is_abnormal":           f.IsAbnormal,
			"abnormal_reason":       f.AbnormalReason,
			"exception_note":        f.ExceptionNote,
			"import_batch_id":       f.ImportBatchID,
			"created_at":            f.CreatedAt,
			"updated_at":            f.UpdatedAt,
			"deadline_at":           f.DeadlineAt,
		})
	}
	return c.JSON(http.StatusOK, forms)
}

func GetForm(c echo.Context) error {
	id := c.Param("id")
	detail := models.FormDetail{}

	err := db.DB.QueryRow(`SELECT f.id, COALESCE(f.batch_no,''), f.form_no, f.store, f.inspection_date, f.drug_name, f.drug_batch,
		f.temperature, COALESCE(f.humidity,0), f.status, f.current_handler, COALESCE(f.next_handler,''),
		f.is_overdue, f.is_abnormal, COALESCE(f.abnormal_reason,''), COALESCE(f.exception_note,''),
		COALESCE(f.import_batch_id,''), f.created_at, f.updated_at, COALESCE(f.deadline_at,''),
		COALESCE(u1.name,''), COALESCE(u2.name,'')
		FROM coldchain_forms f
		LEFT JOIN users u1 ON f.current_handler = u1.username
		LEFT JOIN users u2 ON f.next_handler = u2.username
		WHERE f.id=?`, id).Scan(
		&detail.ID, &detail.BatchNo, &detail.FormNo, &detail.Store, &detail.InspectionDate,
		&detail.DrugName, &detail.DrugBatch, &detail.Temperature, &detail.Humidity, &detail.Status,
		&detail.CurrentHandler, &detail.NextHandler, &detail.IsOverdue, &detail.IsAbnormal,
		&detail.AbnormalReason, &detail.ExceptionNote, &detail.ImportBatchID, &detail.CreatedAt,
		&detail.UpdatedAt, &detail.DeadlineAt, &detail.CurrentHandlerName, &detail.NextHandlerName)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ApiError{Type: "状态", Message: "巡检单不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	detail.Attachments = []models.Attachment{}
	rows, _ := db.DB.Query(`SELECT id, form_id, file_name, file_type, file_path, category, uploaded_by, uploaded_at FROM attachments WHERE form_id=? ORDER BY uploaded_at`, id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var a models.Attachment
			rows.Scan(&a.ID, &a.FormID, &a.FileName, &a.FileType, &a.FilePath, &a.Category, &a.UploadedBy, &a.UploadedAt)
			detail.Attachments = append(detail.Attachments, a)
		}
	}

	detail.ProcessRecords = []models.ProcessRecord{}
	rows, _ = db.DB.Query(`SELECT p.id, p.form_id, p.action, p.from_status, p.to_status, p.operator, p.operator_role, p.remark, p.created_at, u.name
		FROM process_records p LEFT JOIN users u ON p.operator = u.username WHERE p.form_id=? ORDER BY p.created_at`, id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var r models.ProcessRecord
			var name sql.NullString
			rows.Scan(&r.ID, &r.FormID, &r.Action, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.Remark, &r.CreatedAt, &name)
			r.OperatorName = name.String
			detail.ProcessRecords = append(detail.ProcessRecords, r)
		}
	}

	detail.AuditNotes = []models.AuditNote{}
	rows, _ = db.DB.Query(`SELECT n.id, n.form_id, n.note, n.author, n.author_role, n.created_at, u.name
		FROM audit_notes n LEFT JOIN users u ON n.author = u.username WHERE n.form_id=? ORDER BY n.created_at`, id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var n models.AuditNote
			var name sql.NullString
			rows.Scan(&n.ID, &n.FormID, &n.Note, &n.Author, &n.AuthorRole, &n.CreatedAt, &name)
			n.AuthorName = name.String
			detail.AuditNotes = append(detail.AuditNotes, n)
		}
	}

	detail.Exceptions = []models.ExceptionReason{}
	rows, _ = db.DB.Query(`SELECT id, form_id, reason_type, description, reported_by, resolved, created_at FROM exception_reasons WHERE form_id=? ORDER BY created_at`, id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var e models.ExceptionReason
			rows.Scan(&e.ID, &e.FormID, &e.ReasonType, &e.Description, &e.ReportedBy, &e.Resolved, &e.CreatedAt)
			detail.Exceptions = append(detail.Exceptions, e)
		}
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"id":                    detail.ID,
		"batch_no":              detail.BatchNo,
		"form_no":               detail.FormNo,
		"store":                 detail.Store,
		"inspection_date":       detail.InspectionDate,
		"drug_name":             detail.DrugName,
		"drug_batch":            detail.DrugBatch,
		"temperature":           detail.Temperature,
		"humidity":              detail.Humidity,
		"status":                detail.Status,
		"stage":                 getFormStage(id),
		"current_handler":       detail.CurrentHandler,
		"current_handler_name":  detail.CurrentHandlerName,
		"next_handler":          detail.NextHandler,
		"next_handler_name":     detail.NextHandlerName,
		"is_overdue":            detail.IsOverdue,
		"is_abnormal":           detail.IsAbnormal,
		"abnormal_reason":       detail.AbnormalReason,
		"exception_note":        detail.ExceptionNote,
		"import_batch_id":       detail.ImportBatchID,
		"created_at":            detail.CreatedAt,
		"updated_at":            detail.UpdatedAt,
		"deadline_at":           detail.DeadlineAt,
		"attachments":           detail.Attachments,
		"process_records":       detail.ProcessRecords,
		"audit_notes":           detail.AuditNotes,
		"exceptions":            detail.Exceptions,
	})
}

func validateTransition(role, currentStatus, action string) (string, error) {
	valid := map[string]map[string]map[string]string{
		StatusPending: {
			RoleClerk: {
				"退回补正": "",
				"补正": "",
				"办理": "",
				"复核": "",
				"归档": "",
			},
			RolePharma: {
				"退回补正": StatusReturned,
				"办理":     StatusPending,
			},
			RoleManager: {
				"退回补正": "",
				"补正": "",
				"办理": "",
				"复核":     StatusPending,
				"归档":     StatusPending,
			},
			RoleInspector: {
				"退回补正": StatusReturned,
				"办理":     StatusPending,
				"复核":     StatusPending,
				"归档":     StatusPending,
			},
		},
		StatusReturned: {
			RoleClerk: {
				"补正": StatusResubmit,
			},
			RolePharma: {
				"办理": "",
			},
			RoleManager: {
				"办理": "",
				"复核":     "",
				"归档":     "",
			},
			RoleInspector: {
				"补正": StatusResubmit,
			},
		},
		StatusResubmit: {
			RoleClerk: {
				"退回补正": "",
			},
			RolePharma: {
				"退回补正": StatusReturned,
				"办理":     StatusResubmit,
			},
			RoleManager: {
				"退回补正": "",
				"办理": "",
				"复核":     StatusResubmit,
				"归档":     StatusResubmit,
			},
			RoleInspector: {
				"退回补正": StatusReturned,
				"办理":     StatusResubmit,
				"复核":     StatusResubmit,
				"归档":     StatusResubmit,
			},
		},
	}

	actions, ok := valid[currentStatus]
	if !ok {
		return "", fmt.Errorf("状态冲突：当前状态「%s」无合法流转路径", currentStatus)
	}
	byRole, ok := actions[role]
	if !ok {
		return "", fmt.Errorf("权限不足：角色「%s」在当前状态「%s」下无操作权限", role, currentStatus)
	}
	next, ok := byRole[action]
	if !ok || next == "" {
		return "", fmt.Errorf("权限不足：角色「%s」在状态「%s」下不能执行「%s」", role, currentStatus, action)
	}
	return next, nil
}

func hasRequiredAttachments(formID string) error {
	var count int
	db.DB.QueryRow(`SELECT COUNT(*) FROM attachments WHERE form_id=? AND category='temperature_record'`, formID).Scan(&count)
	if count == 0 {
		return fmt.Errorf("材料缺失：缺少温控记录附件")
	}
	db.DB.QueryRow(`SELECT COUNT(*) FROM attachments WHERE form_id=? AND category='drug_record'`, formID).Scan(&count)
	if count == 0 {
		return fmt.Errorf("材料缺失：缺少冷链药品台账附件")
	}
	return nil
}

func checkDeadline(deadlineAt string) bool {
	if deadlineAt == "" {
		return false
	}
	t, err := time.Parse("2006-01-02", deadlineAt)
	if err != nil {
		return false
	}
	return time.Now().After(t.Add(24 * time.Hour))
}

func HandleAction(c echo.Context) error {
	id := c.Param("id")
	var req models.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "请求格式错误"})
	}

	role := userRoleFromContext(c)
	userID := userIDFromContext(c)

	var currentStatus, currentHandler, nextHandler, deadlineAt, store string
	var isAbnormal int
	err := db.DB.QueryRow(`SELECT status, current_handler, next_handler, deadline_at, is_abnormal, store FROM coldchain_forms WHERE id=?`, id).
		Scan(&currentStatus, &currentHandler, &nextHandler, &deadlineAt, &isAbnormal, &store)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ApiError{Type: "状态", Message: "巡检单不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	if !isActionAllowed(id, req.Action) {
		stage := getFormStage(id)
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "状态", Message: fmt.Sprintf("阶段冲突：当前阶段「%s」不能执行「%s」", stage, req.Action)})
	}

	nextStatus, err := validateTransition(role, currentStatus, req.Action)
	if err != nil {
		errType := "状态"
		if strings.Contains(err.Error(), "权限不足") {
			errType = "权限"
		}
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: errType, Message: err.Error()})
	}

	stage := getFormStage(id)
	allowed := false
	switch req.Action {
	case "退回补正":
		allowed = (role == RolePharma && (currentHandler == userID || nextHandler == userID)) ||
			(role == RoleInspector)
	case "补正":
		allowed = (role == RoleClerk && currentHandler == userID) ||
			(role == RoleInspector)
	case "办理":
		allowed = (role == RolePharma && (currentHandler == userID || nextHandler == userID)) ||
			(role == RoleInspector)
	case "复核":
		allowed = (role == RoleManager && (currentHandler == userID || nextHandler == userID)) ||
			(role == RoleInspector)
	case "归档":
		allowed = (role == RoleManager && (currentHandler == userID || nextHandler == userID)) ||
			(role == RoleInspector)
	}
	if stage == StageArchived {
		allowed = false
	}
	if !allowed {
		return c.JSON(http.StatusForbidden, models.ApiError{Type: "权限", Message: "当前处理人不是您，或无权在此状态下操作"})
	}

	if req.Action == "退回补正" && strings.TrimSpace(req.Remark) == "" {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "退回补正时必须填写退回原因"})
	}

	if req.Action == "办理" || req.Action == "复核" || req.Action == "归档" {
		if err := hasRequiredAttachments(id); err != nil {
			return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: err.Error()})
		}
	}

	overdue := 0
	if req.Action == "办理" || req.Action == "补正" {
		if checkDeadline(deadlineAt) {
			overdue = 1
			_, _ = db.DB.Exec(`INSERT INTO exception_reasons(id,form_id,reason_type,description,reported_by) VALUES(?,?,?,?,?)`,
				uuid.New().String(), id, "时限", fmt.Sprintf("%s操作超时，已超出期限", req.Action), "system")
		}
	}
	if isAbnormal == 1 && (req.Action == "办理" || req.Action == "复核") {
		var cnt int
		db.DB.QueryRow(`SELECT COUNT(*) FROM attachments WHERE form_id=? AND category='disposal_record'`, id).Scan(&cnt)
		if cnt == 0 {
			return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "材料缺失：存在温度异常，必须上传异常处置记录附件"})
		}
	}

	newCurrentHandler := ""
	newNextHandler := ""
	switch req.Action {
	case "退回补正":
		db.DB.QueryRow(`SELECT username FROM users WHERE store=? AND role='store_clerk' LIMIT 1`, store).Scan(&newCurrentHandler)
		newNextHandler = nextHandler
		if newNextHandler == "" {
			db.DB.QueryRow(`SELECT username FROM users WHERE store=? AND role='pharmacist' LIMIT 1`, store).Scan(&newNextHandler)
		}
	case "补正":
		newCurrentHandler = currentHandler
		newNextHandler = nextHandler
	case "办理":
		newCurrentHandler = userID
		if req.NextHandler != "" {
			newNextHandler = req.NextHandler
		} else {
			db.DB.QueryRow(`SELECT username FROM users WHERE role='regional_manager' LIMIT 1`).Scan(&newNextHandler)
		}
	case "复核":
		newCurrentHandler = userID
		newNextHandler = userID
	case "归档":
		newCurrentHandler = ""
		newNextHandler = ""
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	updateStatus := nextStatus
	if req.Action == "办理" || req.Action == "复核" || req.Action == "归档" {
		updateStatus = currentStatus
	}

	_, err = tx.Exec(`UPDATE coldchain_forms SET status=?, current_handler=?, next_handler=?, is_overdue=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		updateStatus, newCurrentHandler, newNextHandler, overdue, id)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	recordFromStatus := currentStatus
	recordToStatus := updateStatus

	remarkWithHandler := req.Remark
	if newNextHandler != "" {
		remarkWithHandler += fmt.Sprintf(" [下一处理人：%s]", userNameByID(newNextHandler))
	}
	if remarkWithHandler == "" {
		remarkWithHandler = "-"
	}
	_, err = tx.Exec(`INSERT INTO process_records(id,form_id,action,from_status,to_status,operator,operator_role,remark) VALUES(?,?,?,?,?,?,?,?)`,
		uuid.New().String(), id, req.Action, recordFromStatus, recordToStatus, userID, role, remarkWithHandler)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	if req.Action == "退回补正" {
		_, err = tx.Exec(`INSERT INTO exception_reasons(id,form_id,reason_type,description,reported_by) VALUES(?,?,?,?,?)`,
			uuid.New().String(), id, "状态", fmt.Sprintf("退回补正：%s", req.Remark), userID)
		if err != nil {
			tx.Rollback()
			return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
		}
	}

	autoNote := fmt.Sprintf("%s完成%s操作，状态：%s→%s，阶段：%s→%s，下一处理人：%s",
		userNameByID(userID), req.Action,
		currentStatus, updateStatus,
		stage, getFormStageTx(tx, id),
		userNameByID(newNextHandler))
	if req.Remark != "" {
		autoNote += "，备注：" + req.Remark
	}
	_, err = tx.Exec(`INSERT INTO audit_notes(id,form_id,note,author,author_role) VALUES(?,?,?,?,?)`,
		uuid.New().String(), id, autoNote, userID, role)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	afterStage := getFormStageTx(tx, id)

	tx.Commit()

	return c.JSON(http.StatusOK, map[string]interface{}{
		"status":               updateStatus,
		"stage":                afterStage,
		"message":              "操作成功",
		"current_handler":      newCurrentHandler,
		"current_handler_name": userNameByID(newCurrentHandler),
		"next_handler":         newNextHandler,
		"next_handler_name":    userNameByID(newNextHandler),
	})
}

func CreateForm(c echo.Context) error {
	var form models.ColdchainForm
	if err := c.Bind(&form); err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "请求格式错误"})
	}

	role := userRoleFromContext(c)
	userID := userIDFromContext(c)
	if role != RoleClerk && role != RoleInspector {
		return c.JSON(http.StatusForbidden, models.ApiError{Type: "权限", Message: "只有门店店员或巡检登记员可创建巡检单"})
	}

	id := uuid.New().String()
	formNo := fmt.Sprintf("CC%s%03d", time.Now().Format("200601021504"), time.Now().UnixNano()%1000)

	if form.DeadlineAt == "" {
		form.DeadlineAt = time.Now().AddDate(0, 0, 7).Format("2006-01-02")
	}
	if form.InspectionDate == "" {
		form.InspectionDate = time.Now().Format("2006-01-02")
	}

	isAbnormal := 0
	abnormalReason := ""
	if form.Temperature < 2 || form.Temperature > 8 {
		isAbnormal = 1
		abnormalReason = fmt.Sprintf("温度异常：%.1f℃，超出2-8℃范围", form.Temperature)
	}

	var store string
	db.DB.QueryRow(`SELECT store FROM users WHERE username=?`, userID).Scan(&store)
	if store != "" && form.Store == "" {
		form.Store = store
	}

	var nextHandler string
	if form.NextHandler != "" {
		nextHandler = form.NextHandler
	} else {
		db.DB.QueryRow(`SELECT username FROM users WHERE store=? AND role='pharmacist' LIMIT 1`, form.Store).Scan(&nextHandler)
	}

	_, err := db.DB.Exec(`INSERT INTO coldchain_forms(id,form_no,store,inspection_date,drug_name,drug_batch,temperature,humidity,
		status,current_handler,next_handler,is_overdue,is_abnormal,abnormal_reason,deadline_at)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		id, formNo, form.Store, form.InspectionDate, form.DrugName, form.DrugBatch,
		form.Temperature, form.Humidity, StatusPending, userID, nextHandler, 0, isAbnormal, abnormalReason, form.DeadlineAt)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	_, _ = db.DB.Exec(`INSERT INTO process_records(id,form_id,action,from_status,to_status,operator,operator_role,remark) VALUES(?,?,?,?,?,?,?,?)`,
		uuid.New().String(), id, "提交", "", StatusPending, userID, role, "创建并提交巡检单")

	form.ID = id
	form.FormNo = formNo
	form.Status = StatusPending
	return c.JSON(http.StatusOK, form)
}

func AddAuditNote(c echo.Context) error {
	id := c.Param("id")
	var note models.AuditNote
	if err := c.Bind(&note); err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "请求格式错误"})
	}

	role := userRoleFromContext(c)
	userID := userIDFromContext(c)

	_, err := db.DB.Exec(`INSERT INTO audit_notes(id,form_id,note,author,author_role) VALUES(?,?,?,?,?)`,
		uuid.New().String(), id, note.Note, userID, role)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	return c.JSON(http.StatusOK, map[string]string{"message": "备注已添加"})
}

func BatchImport(c echo.Context) error {
	userID := userIDFromContext(c)
	role := userRoleFromContext(c)

	file, err := c.FormFile("file")
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "未找到上传文件"})
	}

	src, err := file.Open()
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "文件打开失败"})
	}
	defer src.Close()

	reader := csv.NewReader(src)
	records, err := reader.ReadAll()
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "CSV解析失败: " + err.Error()})
	}
	if len(records) < 2 {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "CSV至少包含标题行和一行数据"})
	}

	batchID := uuid.New().String()
	tx, _ := db.DB.Begin()
	_, _ = tx.Exec(`INSERT INTO import_batches(id,file_name,total_count,imported_by) VALUES(?,?,?,?)`,
		batchID, file.Filename, len(records)-1, userID)

	successCount := 0
	failCount := 0

	for i, row := range records[1:] {
		if len(row) < 5 {
			failCount++
			_, _ = tx.Exec(`INSERT INTO import_errors(id,batch_id,row_no,error_reason) VALUES(?,?,?,?)`,
				uuid.New().String(), batchID, i+2, "列数不足，至少需要：门店,巡检日期,药品名称,药品批次,温度")
			continue
		}

		store := strings.TrimSpace(row[0])
		date := strings.TrimSpace(row[1])
		drugName := strings.TrimSpace(row[2])
		drugBatch := strings.TrimSpace(row[3])
		tempStr := strings.TrimSpace(row[4])
		humidStr := ""
		if len(row) > 5 {
			humidStr = strings.TrimSpace(row[5])
		}

		if store == "" || drugName == "" || drugBatch == "" {
			failCount++
			_, _ = tx.Exec(`INSERT INTO import_errors(id,batch_id,row_no,error_reason) VALUES(?,?,?,?)`,
				uuid.New().String(), batchID, i+2, "门店/药品名称/药品批次不能为空")
			continue
		}

		temp, err := strconv.ParseFloat(tempStr, 64)
		if err != nil {
			failCount++
			_, _ = tx.Exec(`INSERT INTO import_errors(id,batch_id,row_no,form_no,error_reason) VALUES(?,?,?,?,?)`,
				uuid.New().String(), batchID, i+2, drugBatch, "温度格式错误，需为数字")
			continue
		}

		var humid float64
		if humidStr != "" {
			humid, _ = strconv.ParseFloat(humidStr, 64)
		}
		if date == "" {
			date = time.Now().Format("2006-01-02")
		}

		isAbnormal := 0
		abnormalReason := ""
		if temp < 2 || temp > 8 {
			isAbnormal = 1
			abnormalReason = fmt.Sprintf("温度异常：%.1f℃，超出2-8℃范围", temp)
		}

		var nextHandler string
		db.DB.QueryRow(`SELECT username FROM users WHERE store=? AND role='pharmacist' LIMIT 1`, store).Scan(&nextHandler)
		if nextHandler == "" {
			db.DB.QueryRow(`SELECT username FROM users WHERE role='pharmacist' LIMIT 1`).Scan(&nextHandler)
		}

		formID := uuid.New().String()
		formNo := fmt.Sprintf("CC%s%03d", time.Now().Format("20060102"), i+1)
		deadline := time.Now().AddDate(0, 0, 7).Format("2006-01-02")

		handler := userID
		if role != RoleClerk {
			rows, _ := db.DB.Query(`SELECT username FROM users WHERE store=? AND role='store_clerk' LIMIT 1`, store)
			if rows != nil {
				if rows.Next() {
					rows.Scan(&handler)
				}
				rows.Close()
			}
		}

		_, err = tx.Exec(`INSERT INTO coldchain_forms(id,form_no,store,inspection_date,drug_name,drug_batch,temperature,humidity,
			status,current_handler,next_handler,is_abnormal,abnormal_reason,deadline_at,import_batch_id)
			VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			formID, formNo, store, date, drugName, drugBatch, temp, humid,
			StatusPending, handler, nextHandler, isAbnormal, abnormalReason, deadline, batchID)
		if err != nil {
			failCount++
			_, _ = tx.Exec(`INSERT INTO import_errors(id,batch_id,row_no,form_no,error_reason) VALUES(?,?,?,?,?)`,
				uuid.New().String(), batchID, i+2, formNo, "数据库写入失败: "+err.Error())
			continue
		}

		_, _ = tx.Exec(`INSERT INTO process_records(id,form_id,action,from_status,to_status,operator,operator_role,remark) VALUES(?,?,?,?,?,?,?,?)`,
			uuid.New().String(), formID, "导入", "", StatusPending, userID, role, "批量导入生成")
		successCount++
	}

	_, _ = tx.Exec(`UPDATE import_batches SET success_count=?, fail_count=? WHERE id=?`, successCount, failCount, batchID)
	tx.Commit()

	return c.JSON(http.StatusOK, map[string]interface{}{
		"batch_id":      batchID,
		"total_count":   len(records) - 1,
		"success_count": successCount,
		"fail_count":    failCount,
	})
}

func ListImportBatches(c echo.Context) error {
	rows, err := db.DB.Query(`SELECT id, file_name, total_count, success_count, fail_count, imported_by, created_at FROM import_batches ORDER BY created_at DESC LIMIT 50`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	defer rows.Close()

	batches := []models.ImportBatch{}
	for rows.Next() {
		var b models.ImportBatch
		rows.Scan(&b.ID, &b.FileName, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.ImportedBy, &b.CreatedAt)
		batches = append(batches, b)
	}
	return c.JSON(http.StatusOK, batches)
}

func ListImportErrors(c echo.Context) error {
	batchID := c.Param("batch_id")
	rows, err := db.DB.Query(`SELECT id, batch_id, row_no, form_no, error_reason FROM import_errors WHERE batch_id=? ORDER BY row_no`, batchID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	defer rows.Close()

	errs := []models.ImportError{}
	for rows.Next() {
		var e models.ImportError
		rows.Scan(&e.ID, &e.BatchID, &e.RowNo, &e.FormNo, &e.ErrorReason)
		errs = append(errs, e)
	}
	return c.JSON(http.StatusOK, errs)
}

func UploadAttachment(c echo.Context) error {
	formID := c.FormValue("form_id")
	category := c.FormValue("category")
	userID := userIDFromContext(c)

	if formID == "" || category == "" {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "form_id和category必填"})
	}
	if category != "temperature_record" && category != "drug_record" && category != "disposal_record" && category != "other" {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "category必须为temperature_record/drug_record/disposal_record/other"})
	}

	file, err := c.FormFile("file")
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "未找到上传文件"})
	}

	src, err := file.Open()
	if err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "文件打开失败"})
	}
	defer src.Close()

	data := make([]byte, file.Size)
	src.Read(data)

	attID := uuid.New().String()
	filePath := fmt.Sprintf("./uploads/%s_%s", attID, file.Filename)

	_ = writeFile(filePath, data)

	_, err = db.DB.Exec(`INSERT INTO attachments(id,form_id,file_name,file_type,file_path,category,uploaded_by) VALUES(?,?,?,?,?,?,?)`,
		attID, formID, file.Filename, file.Header.Get("Content-Type"), filePath, category, userID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}

	return c.JSON(http.StatusOK, models.Attachment{
		ID:         attID,
		FormID:     formID,
		FileName:   file.Filename,
		FileType:   file.Header.Get("Content-Type"),
		FilePath:   filePath,
		Category:   category,
		UploadedBy: userID,
	})
}

func writeFile(path string, data []byte) error {
	return os.WriteFile(path, data, 0644)
}

func GetStats(c echo.Context) error {
	var total, pending, returned, resubmit, overdue, abnormal int
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms`).Scan(&total)
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms WHERE status='待提交'`).Scan(&pending)
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms WHERE status='已退回'`).Scan(&returned)
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms WHERE status='重新提交'`).Scan(&resubmit)
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms WHERE is_overdue=1`).Scan(&overdue)
	db.DB.QueryRow(`SELECT COUNT(*) FROM coldchain_forms WHERE is_abnormal=1`).Scan(&abnormal)

	var stageTodo, stageProcessed, stageReviewed, stageArchived int
	db.DB.QueryRow(`SELECT COUNT(DISTINCT form_id) FROM process_records WHERE action='归档'`).Scan(&stageArchived)
	db.DB.QueryRow(`SELECT COUNT(DISTINCT form_id) FROM process_records WHERE action='复核' AND form_id NOT IN (SELECT form_id FROM process_records WHERE action='归档')`).Scan(&stageReviewed)
	db.DB.QueryRow(`SELECT COUNT(DISTINCT form_id) FROM process_records WHERE action='办理' AND form_id NOT IN (SELECT form_id FROM process_records WHERE action='复核' OR action='归档')`).Scan(&stageProcessed)
	stageTodo = total - stageProcessed - stageReviewed - stageArchived
	if stageTodo < 0 {
		stageTodo = 0
	}

	byStore := []map[string]interface{}{}
	rows, _ := db.DB.Query(`SELECT store, COUNT(*) as cnt, SUM(is_abnormal) as abnormal FROM coldchain_forms GROUP BY store ORDER BY cnt DESC`)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var store string
			var cnt, abn int
			rows.Scan(&store, &cnt, &abn)
			byStore = append(byStore, map[string]interface{}{"store": store, "count": cnt, "abnormal": abn})
		}
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"total":      total,
		"pending":    pending,
		"returned":   returned,
		"resubmit":   resubmit,
		"overdue":    overdue,
		"abnormal":   abnormal,
		"stages": map[string]int{
			"todo":      stageTodo,
			"processed": stageProcessed,
			"reviewed":  stageReviewed,
			"archived":  stageArchived,
		},
		"by_store":   byStore,
	})
}

func ExportForms(c echo.Context) error {
	uid := c.QueryParam("uid")
	role := c.QueryParam("role")
	if uid == "" {
		uid = c.Request().Header.Get("X-User-ID")
	}
	if role == "" {
		role = c.Request().Header.Get("X-User-Role")
	}
	if uid == "" {
		return c.JSON(http.StatusUnauthorized, models.ApiError{Type: "权限", Message: "未登录"})
	}

	rows, err := db.DB.Query(`SELECT id, form_no, store, inspection_date, drug_name, drug_batch, temperature, humidity, status,
		current_handler, next_handler, is_overdue, is_abnormal, created_at FROM coldchain_forms ORDER BY created_at DESC`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	defer rows.Close()

	c.Response().Header().Set(echo.HeaderContentType, "text/csv; charset=utf-8")
	c.Response().Header().Set(echo.HeaderContentDisposition, "attachment; filename=coldchain_export.csv")
	w := csv.NewWriter(c.Response().Writer)
	w.Write([]string{"巡检单号", "门店", "巡检日期", "药品名称", "药品批次", "温度(℃)", "湿度(%)", "状态", "办理阶段", "当前处理人", "下一处理人", "是否逾期", "是否异常", "创建时间"})

	for rows.Next() {
		var id, formNo, store, date, drug, batch, status, createdAt, handler, nextH string
		var temp, humid float64
		var overdue, abnormal int
		rows.Scan(&id, &formNo, &store, &date, &drug, &batch, &temp, &humid, &status, &handler, &nextH, &overdue, &abnormal, &createdAt)
		stage := getFormStage(id)
		w.Write([]string{formNo, store, date, drug, batch, fmt.Sprintf("%.1f", temp), fmt.Sprintf("%.1f", humid), status, stage,
			userNameByID(handler), userNameByID(nextH),
			map[bool]string{true: "是", false: "否"}[overdue == 1],
			map[bool]string{true: "是", false: "否"}[abnormal == 1],
			createdAt})
	}
	w.Flush()
	return nil
}
