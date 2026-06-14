package service

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"trae-123-inspection/internal/database"
	"trae-123-inspection/internal/middleware"
	"trae-123-inspection/internal/models"
)

var (
	ErrOrderNotFound        = errors.New("ORDER_NOT_FOUND")
	ErrVersionMismatch      = errors.New("VERSION_MISMATCH")
	ErrStatusConflict       = errors.New("STATUS_CONFLICT")
	ErrPermissionDenied     = errors.New("PERMISSION_DENIED")
	ErrMissingMaterial      = errors.New("MISSING_INSPECTION_MATERIAL")
	ErrMissingEvidence      = errors.New("MISSING_RECTIFICATION_EVIDENCE")
	ErrExceptionOverdue     = errors.New("EXCEPTION_OVERDUE")
	ErrRectificationOverdue = errors.New("RECTIFICATION_OVERDUE")
	ErrInvalidTransition    = errors.New("INVALID_TRANSITION")
	ErrNotAssignedToYou     = errors.New("NOT_ASSIGNED_TO_YOU")
)

const (
	StatusDraft          = "draft"
	StatusPendingReview  = "pending_review"
	StatusReviewing      = "reviewing"
	StatusPendingConfirm = "pending_confirm"
	StatusConfirmed      = "confirmed"
	StatusRejected       = "rejected"
	StatusRectifying     = "rectifying"
	StatusClosed         = "closed"
)

type ErrorWithCode struct {
	Code    string
	Message string
	Details string
}

func (e *ErrorWithCode) Error() string {
	return e.Message
}

func NewError(code, message, details string) *ErrorWithCode {
	return &ErrorWithCode{Code: code, Message: message, Details: details}
}

func mapError(err error) *models.ErrorResponse {
	if err == nil {
		return nil
	}

	var e *ErrorWithCode
	if errors.As(err, &e) {
		return &models.ErrorResponse{
			Code:    e.Code,
			Message: e.Message,
			Details: e.Details,
		}
	}

	return &models.ErrorResponse{
		Code:    "UNKNOWN_ERROR",
		Message: err.Error(),
	}
}

func validateTransition(from, to string, userRole string) bool {
	validTransitions := map[string]map[string][]string{
		StatusDraft: {
			StatusPendingReview: {"registrar"},
		},
		StatusPendingReview: {
			StatusRejected:       {"supervisor"},
			StatusRectifying:     {"supervisor"},
			StatusPendingConfirm: {"supervisor"},
		},
		StatusRejected: {
			StatusPendingReview: {"registrar"},
		},
		StatusRectifying: {
			StatusPendingConfirm: {"registrar", "supervisor"},
		},
		StatusPendingConfirm: {
			StatusConfirmed: {"reviewer"},
			StatusRejected:  {"reviewer"},
		},
		StatusConfirmed: {
			StatusClosed: {"reviewer"},
		},
	}

	if transitions, ok := validTransitions[from]; ok {
		if roles, ok := transitions[to]; ok {
			for _, r := range roles {
				if r == userRole {
					return true
				}
			}
		}
	}
	return false
}

func validateInspectionMaterial(order *models.InspectionOrder) error {
	if order.InspectionMaterialCount < 1 {
		return NewError("MISSING_INSPECTION_MATERIAL",
			"缺少线路巡检材料",
			fmt.Sprintf("当前巡检材料数: %d，至少需要1份巡检材料", order.InspectionMaterialCount))
	}
	return nil
}

func validateExceptionDeadline(order *models.InspectionOrder, now time.Time) error {
	if order.ExceptionCount > 0 && order.ExceptionDeadline != nil {
		deadline, err := time.Parse("2006-01-02", *order.ExceptionDeadline)
		if err == nil && now.After(deadline) {
			days := int(now.Sub(deadline).Hours() / 24)
			return NewError("EXCEPTION_OVERDUE",
				"异常上报已逾期",
				fmt.Sprintf("异常上报时限为 %s，已逾期 %d 天", *order.ExceptionDeadline, days))
		}
	}
	return nil
}

func validateRectificationEvidence(order *models.InspectionOrder) error {
	if order.ExceptionCount > 0 {
		required := order.ExceptionCount * 2
		if order.RectificationEvidenceCount < required {
			return NewError("MISSING_RECTIFICATION_EVIDENCE",
				"整改跟踪证据不足",
				fmt.Sprintf("需要整改证据 %d 份，当前仅提供 %d 份", required, order.RectificationEvidenceCount))
		}
	}
	return nil
}

func validateRectificationDeadline(order *models.InspectionOrder, now time.Time) error {
	if order.Status == StatusRectifying && order.RectificationDeadline != nil {
		deadline, err := time.Parse("2006-01-02", *order.RectificationDeadline)
		if err == nil && now.After(deadline) {
			days := int(now.Sub(deadline).Hours() / 24)
			return NewError("RECTIFICATION_OVERDUE",
				"整改跟踪已逾期",
				fmt.Sprintf("整改时限为 %s，已逾期 %d 天", *order.RectificationDeadline, days))
		}
	}
	return nil
}

func GetOrderByID(id int) (*models.InspectionOrder, error) {
	var order models.InspectionOrder
	err := database.DB.QueryRow(`
		SELECT id, order_no, line_name, inspection_date, inspector, status, 
		       current_handler, due_date, version, created_by, created_at, updated_at,
		       inspection_material_count, exception_count, rectification_evidence_count,
		       exception_deadline, rectification_deadline
		FROM inspection_orders WHERE id = ?
	`, id).Scan(
		&order.ID, &order.OrderNo, &order.LineName, &order.InspectionDate, &order.Inspector,
		&order.Status, &order.CurrentHandler, &order.DueDate, &order.Version, &order.CreatedBy,
		&order.CreatedAt, &order.UpdatedAt, &order.InspectionMaterialCount, &order.ExceptionCount,
		&order.RectificationEvidenceCount, &order.ExceptionDeadline, &order.RectificationDeadline,
	)

	if err == sql.ErrNoRows {
		return nil, NewError("ORDER_NOT_FOUND", "线路巡检单不存在", fmt.Sprintf("ID: %d", id))
	}
	if err != nil {
		return nil, err
	}
	return &order, nil
}

func GetOrderList(query *models.OrderListQuery, user *middleware.UserContext) (*models.OrderListResponse, error) {
	baseSQL := `FROM inspection_orders WHERE 1=1`
	args := []interface{}{}

	if query.Status != "" {
		baseSQL += " AND status = ?"
		args = append(args, query.Status)
	}

	if user.Role == "registrar" {
		baseSQL += " AND (created_by = ? OR current_handler = ?)"
		args = append(args, user.Username, user.RealName)
	} else if user.Role == "supervisor" {
		baseSQL += " AND current_handler = ?"
		args = append(args, user.RealName)
	} else if user.Role == "reviewer" {
		baseSQL += " AND current_handler = ?"
		args = append(args, user.RealName)
	}

	countSQL := `SELECT COUNT(*) ` + baseSQL
	var total int64
	err := database.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return nil, err
	}

	page := query.Page
	if page < 1 {
		page = 1
	}
	pageSize := query.PageSize
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	listSQL := `SELECT id, order_no, line_name, inspection_date, inspector, status, 
		current_handler, due_date, version, created_by, created_at, updated_at,
		inspection_material_count, exception_count, rectification_evidence_count,
		exception_deadline, rectification_deadline ` + baseSQL + ` ORDER BY created_at DESC LIMIT ? OFFSET ?`
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(listSQL, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	orders := []models.InspectionOrder{}
	for rows.Next() {
		var order models.InspectionOrder
		err := rows.Scan(
			&order.ID, &order.OrderNo, &order.LineName, &order.InspectionDate, &order.Inspector,
			&order.Status, &order.CurrentHandler, &order.DueDate, &order.Version, &order.CreatedBy,
			&order.CreatedAt, &order.UpdatedAt, &order.InspectionMaterialCount, &order.ExceptionCount,
			&order.RectificationEvidenceCount, &order.ExceptionDeadline, &order.RectificationDeadline,
		)
		if err != nil {
			return nil, err
		}
		orders = append(orders, order)
	}

	return &models.OrderListResponse{
		Total: total,
		List:  orders,
	}, nil
}

func GetOrderDetail(id int, user *middleware.UserContext) (*models.OrderDetailResponse, error) {
	order, err := GetOrderByID(id)
	if err != nil {
		return nil, err
	}

	records, err := getRecordsByOrderID(id)
	if err != nil {
		return nil, err
	}

	causes, err := getExceptionCauses(id)
	if err != nil {
		return nil, err
	}

	trackings, err := getTrackingsByOrderID(id)
	if err != nil {
		return nil, err
	}

	attachments, err := getAttachmentsByOrderID(id)
	if err != nil {
		return nil, err
	}

	processingRecords, err := getProcessingRecords(id)
	if err != nil {
		return nil, err
	}

	auditNotes, err := getAuditNotes(id)
	if err != nil {
		return nil, err
	}

	return &models.OrderDetailResponse{
		Order:             *order,
		Records:           records,
		ExceptionCauses:   causes,
		Trackings:         trackings,
		Attachments:       attachments,
		ProcessingRecords: processingRecords,
		AuditNotes:        auditNotes,
	}, nil
}

func getRecordsByOrderID(orderID int) ([]models.InspectionRecord, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_id, record_type, content, location, abnormal_type, abnormal_level,
		       reported_at, rectification_result, rectified_at, version, created_by, created_at, updated_at
		FROM inspection_records WHERE order_id = ? ORDER BY created_at
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := []models.InspectionRecord{}
	for rows.Next() {
		var r models.InspectionRecord
		err := rows.Scan(&r.ID, &r.OrderID, &r.RecordType, &r.Content, &r.Location,
			&r.AbnormalType, &r.AbnormalLevel, &r.ReportedAt, &r.RectificationResult,
			&r.RectifiedAt, &r.Version, &r.CreatedBy, &r.CreatedAt, &r.UpdatedAt)
		if err != nil {
			return nil, err
		}
		records = append(records, r)
	}
	return records, nil
}

func getExceptionCauses(orderID int) ([]models.ExceptionCause, error) {
	rows, err := database.DB.Query(`
		SELECT ec.id, ec.record_id, ec.cause_type, ec.description, ec.created_by, ec.created_at
		FROM exception_causes ec
		JOIN inspection_records ir ON ec.record_id = ir.id
		WHERE ir.order_id = ?
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	causes := []models.ExceptionCause{}
	for rows.Next() {
		var c models.ExceptionCause
		err := rows.Scan(&c.ID, &c.RecordID, &c.CauseType, &c.Description, &c.CreatedBy, &c.CreatedAt)
		if err != nil {
			return nil, err
		}
		causes = append(causes, c)
	}
	return causes, nil
}

func getTrackingsByOrderID(orderID int) ([]models.RectificationTracking, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_id, record_id, tracking_step, action_description, operator,
		       operate_at, evidence_required, evidence_provided, status, created_at
		FROM rectification_trackings WHERE order_id = ? ORDER BY created_at
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	trackings := []models.RectificationTracking{}
	for rows.Next() {
		var t models.RectificationTracking
		err := rows.Scan(&t.ID, &t.OrderID, &t.RecordID, &t.TrackingStep, &t.ActionDescription,
			&t.Operator, &t.OperateAt, &t.EvidenceRequired, &t.EvidenceProvided, &t.Status, &t.CreatedAt)
		if err != nil {
			return nil, err
		}
		trackings = append(trackings, t)
	}
	return trackings, nil
}

func getAttachmentsByOrderID(orderID int) ([]models.Attachment, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_id, record_id, tracking_id, file_name, file_path, file_type,
		       file_size, evidence_type, uploaded_by, uploaded_at
		FROM attachments WHERE order_id = ? ORDER BY uploaded_at
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	attachments := []models.Attachment{}
	for rows.Next() {
		var a models.Attachment
		err := rows.Scan(&a.ID, &a.OrderID, &a.RecordID, &a.TrackingID, &a.FileName, &a.FilePath,
			&a.FileType, &a.FileSize, &a.EvidenceType, &a.UploadedBy, &a.UploadedAt)
		if err != nil {
			return nil, err
		}
		attachments = append(attachments, a)
	}
	return attachments, nil
}

func getProcessingRecords(orderID int) ([]models.ProcessingRecord, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_id, action, from_status, to_status, operator, operate_at, remark, version
		FROM processing_records WHERE order_id = ? ORDER BY operate_at
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := []models.ProcessingRecord{}
	for rows.Next() {
		var r models.ProcessingRecord
		err := rows.Scan(&r.ID, &r.OrderID, &r.Action, &r.FromStatus, &r.ToStatus,
			&r.Operator, &r.OperateAt, &r.Remark, &r.Version)
		if err != nil {
			return nil, err
		}
		records = append(records, r)
	}
	return records, nil
}

func getAuditNotes(orderID int) ([]models.AuditNote, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_id, note_type, content, noted_by, noted_at
		FROM audit_notes WHERE order_id = ? ORDER BY noted_at
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	notes := []models.AuditNote{}
	for rows.Next() {
		var n models.AuditNote
		err := rows.Scan(&n.ID, &n.OrderID, &n.NoteType, &n.Content, &n.NotedBy, &n.NotedAt)
		if err != nil {
			return nil, err
		}
		notes = append(notes, n)
	}
	return notes, nil
}

func CreateOrder(req *models.OrderCreateRequest, user *middleware.UserContext) (*models.InspectionOrder, error) {
	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	orderNo := generateOrderNo()
	inspector := user.RealName
	currentHandler := user.RealName

	result, err := tx.Exec(`
		INSERT INTO inspection_orders (order_no, line_name, inspection_date, inspector, status, 
			current_handler, due_date, version, created_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
	`, orderNo, req.LineName, req.InspectionDate, inspector, StatusDraft,
		currentHandler, req.DueDate, user.Username)
	if err != nil {
		return nil, err
	}

	id, _ := result.LastInsertId()

	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, from_status, to_status, operator, remark, version)
		VALUES (?, ?, NULL, ?, ?, ?, 1)
	`, id, "创建草稿", StatusDraft, user.RealName, "创建线路巡检单")
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return GetOrderByID(int(id))
}

func generateOrderNo() string {
	now := time.Now()
	var maxID int
	database.DB.QueryRow(`SELECT COALESCE(MAX(id), 0) FROM inspection_orders`).Scan(&maxID)
	return fmt.Sprintf("INSP-%d-%04d", now.Year(), maxID+1)
}

func UpdateOrder(req *models.OrderUpdateRequest, user *middleware.UserContext) (*models.InspectionOrder, error) {
	order, err := GetOrderByID(req.ID)
	if err != nil {
		return nil, err
	}

	if order.Version != req.Version {
		return nil, NewError("VERSION_MISMATCH",
			"版本不匹配，请刷新后重试",
			fmt.Sprintf("当前版本: %d，请求版本: %d", order.Version, req.Version))
	}

	if user.Role != "registrar" || order.CreatedBy != user.Username {
		return nil, NewError("PERMISSION_DENIED",
			"无权限修改此单据",
			"只有创建人可以修改草稿状态的单据")
	}

	if order.Status != StatusDraft && order.Status != StatusRejected {
		return nil, NewError("STATUS_CONFLICT",
			"当前状态不允许修改",
			fmt.Sprintf("当前状态: %s", order.Status))
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE inspection_orders 
		SET line_name = ?, inspection_date = ?, inspector = ?, due_date = ?, 
		    version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, req.LineName, req.InspectionDate, req.Inspector, req.DueDate, req.ID, req.Version)
	if err != nil {
		return nil, err
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, operator, remark, version)
		VALUES (?, ?, ?, ?, ?)
	`, req.ID, "修改单据", user.RealName, "修改巡检单信息", order.Version+1)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return GetOrderByID(req.ID)
}

func validateAllChecks(order *models.InspectionOrder, action string, user *middleware.UserContext) error {
	now := time.Now()

	switch action {
	case "submit", "re_submit":
		if err := validateInspectionMaterial(order); err != nil {
			return err
		}
		if err := validateExceptionDeadline(order, now); err != nil {
			return err
		}

	case "approve":
		if err := validateInspectionMaterial(order); err != nil {
			return err
		}
		if order.ExceptionCount > 0 {
			if err := validateExceptionDeadline(order, now); err != nil {
				return err
			}
			if err := validateRectificationEvidence(order); err != nil {
				return err
			}
		}

	case "rectify_complete":
		if err := validateInspectionMaterial(order); err != nil {
			return err
		}
		if err := validateRectificationEvidence(order); err != nil {
			return err
		}
		if err := validateRectificationDeadline(order, now); err != nil {
			return err
		}

	case "confirm":
		if err := validateInspectionMaterial(order); err != nil {
			return err
		}
		if order.ExceptionCount > 0 {
			if err := validateExceptionDeadline(order, now); err != nil {
				return err
			}
			if err := validateRectificationEvidence(order); err != nil {
				return err
			}
		}
	}

	return nil
}

func OrderAction(req *models.OrderActionRequest, user *middleware.UserContext) (*models.InspectionOrder, error) {
	order, err := GetOrderByID(req.ID)
	if err != nil {
		return nil, err
	}

	if order.Version != req.Version {
		return nil, NewError("VERSION_MISMATCH",
			"版本不匹配，请刷新后重试",
			fmt.Sprintf("当前版本: %d，请求版本: %d", order.Version, req.Version))
	}

	targetStatus, err := getTargetStatus(order.Status, req.Action)
	if err != nil {
		return nil, err
	}

	if !validateTransition(order.Status, targetStatus, user.Role) {
		return nil, NewError("PERMISSION_DENIED",
			"无权限执行此操作",
			fmt.Sprintf("角色 %s 不允许从 %s 转换到 %s", user.Role, order.Status, targetStatus))
	}

	if order.CurrentHandler != user.RealName {
		return nil, NewError("NOT_ASSIGNED_TO_YOU",
			"该单据当前处理人不是您",
			fmt.Sprintf("当前处理人: %s", order.CurrentHandler))
	}

	if err := validateAllChecks(order, req.Action, user); err != nil {
		return nil, err
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	newHandler := getNextHandler(targetStatus, user)

	_, err = tx.Exec(`
		UPDATE inspection_orders 
		SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, targetStatus, newHandler, req.ID, req.Version)
	if err != nil {
		return nil, err
	}

	actionName := getActionName(req.Action)
	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, from_status, to_status, operator, remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, req.ID, actionName, order.Status, targetStatus, user.RealName, req.Remark, order.Version+1)
	if err != nil {
		return nil, err
	}

	if req.Remark != "" {
		noteType := getNoteType(req.Action)
		if noteType != "" {
			_, err = tx.Exec(`
				INSERT INTO audit_notes (order_id, note_type, content, noted_by)
				VALUES (?, ?, ?, ?)
			`, req.ID, noteType, req.Remark, user.RealName)
			if err != nil {
				return nil, err
			}
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return GetOrderByID(req.ID)
}

func getTargetStatus(currentStatus, action string) (string, error) {
	transitions := map[string]map[string]string{
		StatusDraft: {
			"submit": StatusPendingReview,
		},
		StatusPendingReview: {
			"reject":         StatusRejected,
			"find_exception": StatusRectifying,
			"approve":        StatusPendingConfirm,
		},
		StatusRejected: {
			"re_submit": StatusPendingReview,
		},
		StatusRectifying: {
			"rectify_complete": StatusPendingConfirm,
		},
		StatusPendingConfirm: {
			"confirm": StatusConfirmed,
			"reject":  StatusRejected,
		},
		StatusConfirmed: {
			"archive": StatusClosed,
		},
	}

	if actionMap, ok := transitions[currentStatus]; ok {
		if target, ok := actionMap[action]; ok {
			return target, nil
		}
	}

	return "", NewError("INVALID_TRANSITION",
		"无效的操作",
		fmt.Sprintf("状态 %s 不支持操作 %s", currentStatus, action))
}

func getActionName(action string) string {
	names := map[string]string{
		"submit":           "提交审核",
		"approve":          "审核通过",
		"reject":           "退回补正",
		"find_exception":   "发现异常",
		"re_submit":        "重新提交",
		"rectify_complete": "整改完成",
		"confirm":          "确认归档",
		"archive":          "归档",
	}
	if name, ok := names[action]; ok {
		return name
	}
	return action
}

func getNoteType(action string) string {
	types := map[string]string{
		"reject":  "rejection",
		"approve": "approval",
		"confirm": "confirmation",
	}
	return types[action]
}

func getNextHandler(targetStatus string, user *middleware.UserContext) string {
	switch targetStatus {
	case StatusPendingReview:
		return "李主管"
	case StatusRejected:
		return "张登记"
	case StatusRectifying:
		return "张登记"
	case StatusPendingConfirm:
		return "王复核"
	case StatusConfirmed:
		return user.RealName
	case StatusClosed:
		return user.RealName
	default:
		return user.RealName
	}
}

func BatchAction(req *models.BatchActionRequest, user *middleware.UserContext) (*models.BatchActionResponse, error) {
	results := []models.BatchResultItem{}
	successCount := 0
	failCount := 0

	for _, item := range req.Items {
		itemResult := models.BatchResultItem{ID: item.ID}

		order, err := GetOrderByID(item.ID)
		if err != nil {
			e := mapError(err)
			itemResult.Success = false
			itemResult.Message = e.Message
			itemResult.Code = e.Code
			failCount++
			results = append(results, itemResult)
			continue
		}

		if order.Version != item.Version {
			itemResult.Success = false
			itemResult.Message = fmt.Sprintf("版本不匹配，当前版本: %d，请求版本: %d", order.Version, item.Version)
			itemResult.Code = "VERSION_MISMATCH"
			failCount++
			results = append(results, itemResult)
			continue
		}

		if order.CurrentHandler != user.RealName {
			itemResult.Success = false
			itemResult.Message = fmt.Sprintf("当前处理人: %s，不是您", order.CurrentHandler)
			itemResult.Code = "NOT_ASSIGNED_TO_YOU"
			failCount++
			results = append(results, itemResult)
			continue
		}

		targetStatus, err := getTargetStatus(order.Status, req.Action)
		if err != nil {
			e := mapError(err)
			itemResult.Success = false
			itemResult.Message = e.Message
			itemResult.Code = e.Code
			failCount++
			results = append(results, itemResult)
			continue
		}

		if !validateTransition(order.Status, targetStatus, user.Role) {
			itemResult.Success = false
			itemResult.Message = fmt.Sprintf("角色 %s 无权从 %s 转换到 %s", user.Role, order.Status, targetStatus)
			itemResult.Code = "PERMISSION_DENIED"
			failCount++
			results = append(results, itemResult)
			continue
		}

		if err := validateAllChecks(order, req.Action, user); err != nil {
			e := mapError(err)
			itemResult.Success = false
			itemResult.Message = e.Message
			itemResult.Code = e.Code
			failCount++
			results = append(results, itemResult)
			continue
		}

		actionReq := &models.OrderActionRequest{
			ID:      item.ID,
			Version: item.Version,
			Action:  req.Action,
			Remark:  req.Remark,
		}

		_, err = OrderAction(actionReq, user)
		if err != nil {
			e := mapError(err)
			itemResult.Success = false
			itemResult.Message = e.Message
			itemResult.Code = e.Code
			failCount++
		} else {
			itemResult.Success = true
			itemResult.Message = "操作成功"
			successCount++
		}

		results = append(results, itemResult)
	}

	return &models.BatchActionResponse{
		Results:      results,
		SuccessCount: successCount,
		FailCount:    failCount,
	}, nil
}

func AddRecord(req *models.RecordCreateRequest, user *middleware.UserContext) (*models.InspectionRecord, error) {
	order, err := GetOrderByID(req.OrderID)
	if err != nil {
		return nil, err
	}

	if order.CreatedBy != user.Username && order.CurrentHandler != user.RealName {
		return nil, NewError("PERMISSION_DENIED",
			"无权限添加记录",
			"只有创建人或当前处理人可以添加记录")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var materialCount, exceptionCount int
	database.DB.QueryRow(`
		SELECT COUNT(*) FROM inspection_records WHERE order_id = ? AND record_type = 'inspection'
	`, req.OrderID).Scan(&materialCount)
	database.DB.QueryRow(`
		SELECT COUNT(*) FROM inspection_records WHERE order_id = ? AND record_type = 'exception'
	`, req.OrderID).Scan(&exceptionCount)

	var result sql.Result
	var recordID int64

	if req.RecordType == "inspection" {
		result, err = tx.Exec(`
			INSERT INTO inspection_records (order_id, record_type, content, location, version, created_by)
			VALUES (?, ?, ?, ?, 1, ?)
		`, req.OrderID, req.RecordType, req.Content, req.Location, user.Username)
		materialCount++
	} else if req.RecordType == "exception" {
		now := time.Now()
		result, err = tx.Exec(`
			INSERT INTO inspection_records (order_id, record_type, content, location, abnormal_type, abnormal_level, reported_at, version, created_by)
			VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
		`, req.OrderID, req.RecordType, req.Content, req.Location, req.AbnormalType, req.AbnormalLevel, now, user.Username)
		exceptionCount++
	} else if req.RecordType == "rectification" {
		now := time.Now()
		result, err = tx.Exec(`
			INSERT INTO inspection_records (order_id, record_type, content, location, rectification_result, rectified_at, version, created_by)
			VALUES (?, ?, ?, ?, ?, ?, 1, ?)
		`, req.OrderID, req.RecordType, req.Content, req.Location, req.Content, now, user.Username)
	}

	if err != nil {
		return nil, err
	}

	recordID, _ = result.LastInsertId()

	_, err = tx.Exec(`
		UPDATE inspection_orders 
		SET inspection_material_count = ?, exception_count = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, materialCount, exceptionCount, req.OrderID)
	if err != nil {
		return nil, err
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, operator, remark, version)
		VALUES (?, ?, ?, ?, ?)
	`, req.OrderID, "添加记录", user.RealName, fmt.Sprintf("添加%s记录", getRecordTypeName(req.RecordType)), order.Version)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	var record models.InspectionRecord
	database.DB.QueryRow(`
		SELECT id, order_id, record_type, content, location, abnormal_type, abnormal_level,
		       reported_at, rectification_result, rectified_at, version, created_by, created_at, updated_at
		FROM inspection_records WHERE id = ?
	`, recordID).Scan(&record.ID, &record.OrderID, &record.RecordType, &record.Content, &record.Location,
		&record.AbnormalType, &record.AbnormalLevel, &record.ReportedAt, &record.RectificationResult,
		&record.RectifiedAt, &record.Version, &record.CreatedBy, &record.CreatedAt, &record.UpdatedAt)

	return &record, nil
}

func getRecordTypeName(recordType string) string {
	names := map[string]string{
		"inspection":    "巡检",
		"exception":     "异常",
		"rectification": "整改",
	}
	return names[recordType]
}

func GetStatistics(user *middleware.UserContext) (*models.StatisticsResponse, error) {
	var resp models.StatisticsResponse

	baseWhere := "WHERE 1=1"
	args := []interface{}{}

	if user.Role == "registrar" {
		baseWhere += " AND (created_by = ? OR current_handler = ?)"
		args = append(args, user.Username, user.RealName)
	} else if user.Role == "supervisor" || user.Role == "reviewer" {
		baseWhere += " AND current_handler = ?"
		args = append(args, user.RealName)
	}

	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND status IN ('pending_confirm')`, args...).Scan(&resp.ToConfirm)
	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND (status = 'rectifying' OR exception_count > 0)`, args...).Scan(&resp.Abnormal)
	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND status IN ('confirmed', 'closed')`, args...).Scan(&resp.Rechecked)

	now := time.Now()
	normalDate := now.AddDate(0, 0, 7).Format("2006-01-02")
	nearDate := now.Format("2006-01-02")

	normalArgs := append([]interface{}{normalDate}, args...)
	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND due_date > ? AND status NOT IN ('confirmed', 'closed')`, normalArgs...).Scan(&resp.Normal)

	nearArgs := append([]interface{}{nearDate, normalDate}, args...)
	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND due_date >= ? AND due_date <= ? AND status NOT IN ('confirmed', 'closed')`, nearArgs...).Scan(&resp.NearDue)

	overdueArgs := append([]interface{}{nearDate}, args...)
	database.DB.QueryRow(`SELECT COUNT(*) FROM inspection_orders `+baseWhere+` AND due_date < ? AND status NOT IN ('confirmed', 'closed')`, overdueArgs...).Scan(&resp.Overdue)

	return &resp, nil
}

func GetDeadlineWarnings(user *middleware.UserContext) ([]models.DeadlineWarningItem, error) {
	baseSQL := `
		SELECT id, order_no, line_name, status, due_date, current_handler
		FROM inspection_orders 
		WHERE status NOT IN ('confirmed', 'closed')
	`
	args := []interface{}{}

	if user.Role == "registrar" {
		baseSQL += " AND (created_by = ? OR current_handler = ?)"
		args = append(args, user.Username, user.RealName)
	} else if user.Role == "supervisor" || user.Role == "reviewer" {
		baseSQL += " AND current_handler = ?"
		args = append(args, user.RealName)
	}

	baseSQL += " ORDER BY due_date ASC"

	rows, err := database.DB.Query(baseSQL, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now()
	items := []models.DeadlineWarningItem{}

	for rows.Next() {
		var item models.DeadlineWarningItem
		err := rows.Scan(&item.ID, &item.OrderNo, &item.LineName, &item.Status, &item.DueDate, &item.CurrentHandler)
		if err != nil {
			return nil, err
		}

		dueDate, _ := time.Parse("2006-01-02", item.DueDate)
		days := int(dueDate.Sub(now).Hours() / 24)
		item.DaysRemaining = days

		if days < 0 {
			item.WarningLevel = "overdue"
		} else if days <= 7 {
			item.WarningLevel = "near_due"
		} else {
			item.WarningLevel = "normal"
		}

		items = append(items, item)
	}

	return items, nil
}

func GetAllOrdersForDirectAPITest() ([]models.InspectionOrder, error) {
	rows, err := database.DB.Query(`
		SELECT id, order_no, line_name, inspection_date, inspector, status, 
		       current_handler, due_date, version, created_by, created_at, updated_at,
		       inspection_material_count, exception_count, rectification_evidence_count,
		       exception_deadline, rectification_deadline
		FROM inspection_orders ORDER BY id
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	orders := []models.InspectionOrder{}
	for rows.Next() {
		var order models.InspectionOrder
		err := rows.Scan(
			&order.ID, &order.OrderNo, &order.LineName, &order.InspectionDate, &order.Inspector,
			&order.Status, &order.CurrentHandler, &order.DueDate, &order.Version, &order.CreatedBy,
			&order.CreatedAt, &order.UpdatedAt, &order.InspectionMaterialCount, &order.ExceptionCount,
			&order.RectificationEvidenceCount, &order.ExceptionDeadline, &order.RectificationDeadline,
		)
		if err != nil {
			return nil, err
		}
		orders = append(orders, order)
	}
	return orders, nil
}

func AddExceptionCause(req *models.ExceptionCauseCreateRequest, user *middleware.UserContext) (*models.ExceptionCause, error) {
	order, err := GetOrderByID(req.OrderID)
	if err != nil {
		return nil, err
	}

	if order.CreatedBy != user.Username && order.CurrentHandler != user.RealName {
		return nil, NewError("PERMISSION_DENIED", "无权限添加异常原因", "只有创建人或当前处理人可以添加")
	}

	var recordType string
	err = database.DB.QueryRow(`SELECT record_type FROM inspection_records WHERE id = ? AND order_id = ?`, req.RecordID, req.OrderID).Scan(&recordType)
	if err == sql.ErrNoRows {
		return nil, NewError("INVALID_RECORD", "异常记录不存在或不属于该单据", fmt.Sprintf("记录ID: %d", req.RecordID))
	}
	if err != nil {
		return nil, err
	}
	if recordType != "exception" {
		return nil, NewError("INVALID_RECORD_TYPE", "记录类型不匹配", "异常原因只能添加到异常类型记录")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	result, err := tx.Exec(`
		INSERT INTO exception_causes (record_id, cause_type, description, created_by)
		VALUES (?, ?, ?, ?)
	`, req.RecordID, req.CauseType, req.Description, user.Username)
	if err != nil {
		return nil, err
	}

	id, _ := result.LastInsertId()

	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, operator, remark, version)
		VALUES (?, ?, ?, ?, ?)
	`, req.OrderID, "添加异常原因", user.RealName, fmt.Sprintf("添加异常原因: %s - %s", req.CauseType, req.Description), order.Version)
	if err != nil {
		return nil, err
	}

	_, err = tx.Exec(`
		INSERT INTO audit_notes (order_id, note_type, content, noted_by)
		VALUES (?, ?, ?, ?)
	`, req.OrderID, "exception_cause", fmt.Sprintf("异常原因: %s - %s", req.CauseType, req.Description), user.RealName)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	var cause models.ExceptionCause
	database.DB.QueryRow(`SELECT id, record_id, cause_type, description, created_by, created_at FROM exception_causes WHERE id = ?`, id).
		Scan(&cause.ID, &cause.RecordID, &cause.CauseType, &cause.Description, &cause.CreatedBy, &cause.CreatedAt)

	return &cause, nil
}

func AddRectificationTracking(req *models.RectificationTrackingCreateRequest, user *middleware.UserContext) (*models.RectificationTracking, error) {
	order, err := GetOrderByID(req.OrderID)
	if err != nil {
		return nil, err
	}

	if order.CreatedBy != user.Username && order.CurrentHandler != user.RealName {
		return nil, NewError("PERMISSION_DENIED", "无权限添加整改跟踪", "只有创建人或当前处理人可以添加")
	}

	var recordType string
	err = database.DB.QueryRow(`SELECT record_type FROM inspection_records WHERE id = ? AND order_id = ?`, req.RecordID, req.OrderID).Scan(&recordType)
	if err == sql.ErrNoRows {
		return nil, NewError("INVALID_RECORD", "巡检记录不存在或不属于该单据", fmt.Sprintf("记录ID: %d", req.RecordID))
	}
	if err != nil {
		return nil, err
	}
	if recordType != "exception" {
		return nil, NewError("INVALID_RECORD_TYPE", "整改跟踪只能关联异常记录", fmt.Sprintf("记录ID %d 的类型为 %s，需要 exception", req.RecordID, recordType))
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	now := time.Now()
	result, err := tx.Exec(`
		INSERT INTO rectification_trackings (order_id, record_id, tracking_step, action_description, operator, operate_at, evidence_required, evidence_provided, status)
		VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pending')
	`, req.OrderID, req.RecordID, req.TrackingStep, req.ActionDescription, user.RealName, now, req.EvidenceRequired)
	if err != nil {
		return nil, err
	}

	id, _ := result.LastInsertId()

	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, operator, remark, version)
		VALUES (?, ?, ?, ?, ?)
	`, req.OrderID, "添加整改跟踪", user.RealName, fmt.Sprintf("整改步骤: %s", req.TrackingStep), order.Version)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	var tracking models.RectificationTracking
	database.DB.QueryRow(`
		SELECT id, order_id, record_id, tracking_step, action_description, operator, operate_at, evidence_required, evidence_provided, status, created_at
		FROM rectification_trackings WHERE id = ?
	`, id).Scan(&tracking.ID, &tracking.OrderID, &tracking.RecordID, &tracking.TrackingStep, &tracking.ActionDescription,
		&tracking.Operator, &tracking.OperateAt, &tracking.EvidenceRequired, &tracking.EvidenceProvided, &tracking.Status, &tracking.CreatedAt)

	return &tracking, nil
}

func AddAttachment(req *models.AttachmentCreateRequest, user *middleware.UserContext) (*models.Attachment, error) {
	order, err := GetOrderByID(req.OrderID)
	if err != nil {
		return nil, err
	}

	if order.CreatedBy != user.Username && order.CurrentHandler != user.RealName {
		return nil, NewError("PERMISSION_DENIED", "无权限上传附件", "只有创建人或当前处理人可以上传")
	}

	if req.TrackingID > 0 {
		var trackingRecordID int
		err = database.DB.QueryRow(`SELECT record_id FROM rectification_trackings WHERE id = ? AND order_id = ?`, req.TrackingID, req.OrderID).Scan(&trackingRecordID)
		if err == sql.ErrNoRows {
			return nil, NewError("INVALID_TRACKING", "关联整改跟踪不存在或不属于该单据", fmt.Sprintf("跟踪ID: %d", req.TrackingID))
		}
		if err != nil {
			return nil, err
		}
		if req.RecordID > 0 && trackingRecordID != req.RecordID {
			return nil, NewError("TRACKING_RECORD_MISMATCH", "整改跟踪与记录不匹配", fmt.Sprintf("跟踪ID %d 属于记录ID %d，请求记录ID %d", req.TrackingID, trackingRecordID, req.RecordID))
		}
		if req.RecordID == 0 {
			req.RecordID = trackingRecordID
		}
	}

	var recordType string
	if req.RecordID > 0 {
		err = database.DB.QueryRow(`SELECT record_type FROM inspection_records WHERE id = ? AND order_id = ?`, req.RecordID, req.OrderID).Scan(&recordType)
		if err == sql.ErrNoRows {
			return nil, NewError("INVALID_RECORD", "关联记录不存在或不属于该单据", fmt.Sprintf("记录ID: %d", req.RecordID))
		}
		if err != nil {
			return nil, err
		}

		switch req.EvidenceType {
		case "inspection_material":
			if recordType != "inspection" {
				return nil, NewError("INVALID_RECORD_TYPE", "巡检材料只能关联巡检记录", fmt.Sprintf("记录ID %d 的类型为 %s，需要 inspection", req.RecordID, recordType))
			}
		case "before_repair", "after_repair":
			if recordType != "exception" {
				return nil, NewError("INVALID_RECORD_TYPE", "整改前后照片只能关联异常记录", fmt.Sprintf("记录ID %d 的类型为 %s，需要 exception", req.RecordID, recordType))
			}
		case "rectification_report", "acceptance":
			if recordType != "rectification" && recordType != "exception" {
				return nil, NewError("INVALID_RECORD_TYPE", "整改报告/验收报告只能关联整改或异常记录", fmt.Sprintf("记录ID %d 的类型为 %s，需要 rectification 或 exception", req.RecordID, recordType))
			}
		}
	} else if req.EvidenceType != "" && req.EvidenceType != "inspection_material" {
		return nil, NewError("EVIDENCE_REQUIRES_RECORD", "整改证据必须关联记录节点", fmt.Sprintf("证据类型 %s 需要关联异常或整改记录", req.EvidenceType))
	}

	var recordIDPtr, trackingIDPtr *int
	if req.RecordID > 0 {
		recordIDPtr = &req.RecordID
	}
	if req.TrackingID > 0 {
		trackingIDPtr = &req.TrackingID
	}

	var evidenceTypePtr *string
	if req.EvidenceType != "" {
		evidenceTypePtr = &req.EvidenceType
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	result, err := tx.Exec(`
		INSERT INTO attachments (order_id, record_id, tracking_id, file_name, file_path, file_type, file_size, evidence_type, uploaded_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, req.OrderID, recordIDPtr, trackingIDPtr, req.FileName, req.FilePath, req.FileType, req.FileSize, evidenceTypePtr, user.Username)
	if err != nil {
		return nil, err
	}

	id, _ := result.LastInsertId()

	evidenceLabel := ""
	if req.EvidenceType != "" {
		evidenceLabel = fmt.Sprintf(" [%s]", req.EvidenceType)
	}
	_, err = tx.Exec(`
		INSERT INTO processing_records (order_id, action, operator, remark, version)
		VALUES (?, ?, ?, ?, ?)
	`, req.OrderID, "上传附件", user.RealName, fmt.Sprintf("上传附件: %s%s", req.FileName, evidenceLabel), order.Version)
	if err != nil {
		return nil, err
	}

	_, err = tx.Exec(`
		INSERT INTO audit_notes (order_id, note_type, content, noted_by)
		VALUES (?, ?, ?, ?)
	`, req.OrderID, "attachment", fmt.Sprintf("上传附件: %s%s (记录ID: %d, 跟踪ID: %d)", req.FileName, evidenceLabel, req.RecordID, req.TrackingID), user.RealName)
	if err != nil {
		return nil, err
	}

	isEvidence := req.EvidenceType == "after_repair" || req.EvidenceType == "acceptance" || req.EvidenceType == "rectification_report"
	if isEvidence {
		_, err = tx.Exec(`
			UPDATE inspection_orders
			SET rectification_evidence_count = rectification_evidence_count + 1, updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`, req.OrderID)
		if err != nil {
			return nil, err
		}
	}

	if req.TrackingID > 0 {
		_, err = tx.Exec(`
			UPDATE rectification_trackings
			SET evidence_provided = evidence_provided + 1
			WHERE id = ?
		`, req.TrackingID)
		if err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	var att models.Attachment
	database.DB.QueryRow(`
		SELECT id, order_id, record_id, tracking_id, file_name, file_path, file_type, file_size, evidence_type, uploaded_by, uploaded_at
		FROM attachments WHERE id = ?
	`, id).Scan(&att.ID, &att.OrderID, &att.RecordID, &att.TrackingID, &att.FileName, &att.FilePath,
		&att.FileType, &att.FileSize, &att.EvidenceType, &att.UploadedBy, &att.UploadedAt)

	return &att, nil
}
