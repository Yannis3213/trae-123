package services

import (
	database_sql "database/sql"
	"fmt"
	"strings"
	"time"

	"water-workorder/internal/database"
	"water-workorder/internal/models"
)

type WorkOrderService struct{}

func NewWorkOrderService() *WorkOrderService {
	return &WorkOrderService{}
}

func (s *WorkOrderService) GetList(query *models.WorkOrderQuery, user *models.User) ([]models.WorkOrder, int64, error) {
	where := []string{"1=1"}
	args := []interface{}{}

	if query.Status != "" {
		where = append(where, "wo.status = ?")
		args = append(args, query.Status)
	}

	if user.Role == models.RoleMeterSupervisor {
		where = append(where, "(wo.current_handler = ? OR wo.current_handler IS NULL)")
		args = append(args, user.ID)
	} else if user.Role == models.RoleWindowStaff {
		where = append(where, "wo.report_by = ?")
		args = append(args, user.ID)
	} else if user.Role == models.RoleBusinessManager {
		where = append(where, "wo.status IN ('review_passed', 'synced')")
	}

	if query.IsOverdue != nil {
		val := 0
		if *query.IsOverdue {
			val = 1
		}
		where = append(where, "wo.is_overdue = ?")
		args = append(args, val)
	}

	if query.IsTimeout != nil {
		val := 0
		if *query.IsTimeout {
			val = 1
		}
		where = append(where, "wo.is_timeout = ?")
		args = append(args, val)
	}

	if query.Keyword != "" {
		kw := "%" + query.Keyword + "%"
		where = append(where, "(wo.order_no LIKE ? OR wo.customer_name LIKE ? OR wo.customer_address LIKE ?)")
		args = append(args, kw, kw, kw)
	}

	whereSQL := strings.Join(where, " AND ")

	countSQL := fmt.Sprintf(`
		SELECT COUNT(*) FROM work_orders wo WHERE %s
	`, whereSQL)

	var total int64
	err := database.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	page := 1
	pageSize := 20
	if query.Page > 0 {
		page = query.Page
	}
	if query.PageSize > 0 {
		pageSize = query.PageSize
	}
	offset := (page - 1) * pageSize

	limitSQL := fmt.Sprintf(` LIMIT %d OFFSET %d`, pageSize, offset)

	sql := fmt.Sprintf(`
		SELECT wo.id, wo.order_no, wo.status, wo.version, wo.is_overdue, wo.is_timeout,
		       wo.due_date, wo.customer_name, wo.customer_phone, wo.customer_address,
		       wo.report_source, wo.report_time, wo.report_content, wo.leak_type, wo.leak_location,
		       wo.report_evidence, wo.report_by, wo.report_verified,
		       wo.dispatch_time, wo.dispatch_person, wo.repair_team, wo.repair_content,
		       wo.material_used, wo.repair_evidence, wo.cost_amount, wo.dispatch_verified,
		       wo.visit_time, wo.visit_person, wo.visit_result, wo.customer_satisfaction,
		       wo.visit_evidence, wo.visit_verified,
		       wo.current_handler, wo.batch_id, wo.ledger_id,
		       wo.created_at, wo.updated_at,
		       ib.batch_no, ol.ledger_no, ol.source_system, ol.import_diff
		FROM work_orders wo
		LEFT JOIN import_batches ib ON wo.batch_id = ib.id
		LEFT JOIN offline_ledgers ol ON wo.ledger_id = ol.id
		WHERE %s
		ORDER BY wo.created_at DESC
		%s
	`, whereSQL, limitSQL)

	rows, err := database.DB.Query(sql, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	orders := []models.WorkOrder{}
	for rows.Next() {
		wo, err := scanWorkOrder(rows)
		if err != nil {
			return nil, 0, err
		}

		wo.CanEdit = canEditWorkOrder(&wo, user)
		wo.CanApprove = canApproveWorkOrder(&wo, user)
		wo.CanReturn = canReturnWorkOrder(&wo, user)
		wo.HasAllMaterials, wo.MissingMaterials = checkMaterialsComplete(&wo)

		orders = append(orders, wo)
	}

	return orders, total, nil
}

type rowScanner interface {
	Scan(dest ...interface{}) error
}

func scanWorkOrder(scanner rowScanner) (models.WorkOrder, error) {
	var wo models.WorkOrder
	var reportEvidence, repairEvidence, visitEvidence database_sql.NullString
	var reportBy, dispatchPerson, visitPerson, currentHandler database_sql.NullString
	var batchNo, ledgerNo, sourceSystem, importDiff database_sql.NullString
	var dueDate, customerName, customerPhone, customerAddress database_sql.NullString
	var reportSource, reportTime, reportContent, leakType, leakLocation database_sql.NullString
	var dispatchTime, repairTeam, repairContent, materialUsed database_sql.NullString
	var visitTime, visitResult database_sql.NullString
	var batchID, ledgerID, createdAt, updatedAt database_sql.NullString

	var version database_sql.NullInt64
	var isOverdue, isTimeout database_sql.NullInt64
	var reportVerified, dispatchVerified, visitVerified database_sql.NullInt64
	var customerSatisfaction database_sql.NullInt64
	var costAmount database_sql.NullFloat64

	err := scanner.Scan(
		&wo.ID, &wo.OrderNo, &wo.Status, &version, &isOverdue, &isTimeout,
		&dueDate, &customerName, &customerPhone, &customerAddress,
		&reportSource, &reportTime, &reportContent, &leakType, &leakLocation,
		&reportEvidence, &reportBy, &reportVerified,
		&dispatchTime, &dispatchPerson, &repairTeam, &repairContent,
		&materialUsed, &repairEvidence, &costAmount, &dispatchVerified,
		&visitTime, &visitPerson, &visitResult, &customerSatisfaction,
		&visitEvidence, &visitVerified,
		&currentHandler, &batchID, &ledgerID,
		&createdAt, &updatedAt,
		&batchNo, &ledgerNo, &sourceSystem, &importDiff,
	)

	if err != nil {
		return wo, err
	}

	wo.StatusName = wo.Status.Name()
	wo.Version = int(version.Int64)
	wo.IsOverdue = int(isOverdue.Int64)
	wo.IsTimeout = int(isTimeout.Int64)
	wo.ReportVerified = int(reportVerified.Int64)
	wo.DispatchVerified = int(dispatchVerified.Int64)
	wo.VisitVerified = int(visitVerified.Int64)
	wo.CustomerSatisfaction = int(customerSatisfaction.Int64)
	wo.CostAmount = costAmount.Float64
	wo.DueDate = dueDate.String
	wo.CustomerName = customerName.String
	wo.CustomerPhone = customerPhone.String
	wo.CustomerAddress = customerAddress.String
	wo.ReportSource = reportSource.String
	wo.ReportTime = reportTime.String
	wo.ReportContent = reportContent.String
	wo.LeakType = leakType.String
	wo.LeakLocation = leakLocation.String
	wo.ReportEvidence = parseEvidence(reportEvidence)
	wo.RepairEvidence = parseEvidence(repairEvidence)
	wo.VisitEvidence = parseEvidence(visitEvidence)
	wo.ReportBy = reportBy.String
	wo.ReportByName = GetUserNameByID(reportBy.String)
	wo.DispatchTime = dispatchTime.String
	wo.DispatchPerson = dispatchPerson.String
	wo.DispatchPersonName = GetUserNameByID(dispatchPerson.String)
	wo.RepairTeam = repairTeam.String
	wo.RepairContent = repairContent.String
	wo.MaterialUsed = materialUsed.String
	wo.VisitTime = visitTime.String
	wo.VisitPerson = visitPerson.String
	wo.VisitPersonName = GetUserNameByID(visitPerson.String)
	wo.VisitResult = visitResult.String
	wo.CurrentHandler = currentHandler.String
	wo.CurrentHandlerName = GetUserNameByID(currentHandler.String)
	wo.BatchID = batchID.String
	wo.LedgerID = ledgerID.String
	wo.BatchNo = batchNo.String
	wo.LedgerNo = ledgerNo.String
	wo.Source = sourceSystem.String
	wo.ImportDiff = importDiff.String
	wo.CreatedAt = createdAt.String
	wo.UpdatedAt = updatedAt.String

	return wo, nil
}

func (s *WorkOrderService) GetDetail(id string, user *models.User) (*models.WorkOrder, error) {
	sql := `
		SELECT wo.id, wo.order_no, wo.status, wo.version, wo.is_overdue, wo.is_timeout,
		       wo.due_date, wo.customer_name, wo.customer_phone, wo.customer_address,
		       wo.report_source, wo.report_time, wo.report_content, wo.leak_type, wo.leak_location,
		       wo.report_evidence, wo.report_by, wo.report_verified,
		       wo.dispatch_time, wo.dispatch_person, wo.repair_team, wo.repair_content,
		       wo.material_used, wo.repair_evidence, wo.cost_amount, wo.dispatch_verified,
		       wo.visit_time, wo.visit_person, wo.visit_result, wo.customer_satisfaction,
		       wo.visit_evidence, wo.visit_verified,
		       wo.current_handler, wo.batch_id, wo.ledger_id,
		       wo.created_at, wo.updated_at,
		       ib.batch_no, ol.ledger_no, ol.source_system, ol.import_diff
		FROM work_orders wo
		LEFT JOIN import_batches ib ON wo.batch_id = ib.id
		LEFT JOIN offline_ledgers ol ON wo.ledger_id = ol.id
		WHERE wo.id = ?
	`

	row := database.DB.QueryRow(sql, id)
	wo, err := scanWorkOrder(row)
	if err != nil {
		if err == database_sql.ErrNoRows {
			return nil, fmt.Errorf("工单不存在")
		}
		return nil, err
	}

	wo.CanEdit = canEditWorkOrder(&wo, user)
	wo.CanApprove = canApproveWorkOrder(&wo, user)
	wo.CanReturn = canReturnWorkOrder(&wo, user)
	wo.HasAllMaterials, wo.MissingMaterials = checkMaterialsComplete(&wo)

	wo.Exceptions, _ = s.getExceptions(id)
	wo.Records, _ = s.getRecords(id)
	wo.AuditNotes, _ = s.getAuditNotes(id)
	wo.Attachments, _ = s.getAttachments(id)

	return &wo, nil
}

func (s *WorkOrderService) Create(req *models.WorkOrderCreate, user *models.User) (*models.WorkOrder, error) {
	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	id := newID()
	orderNo := fmt.Sprintf("WO%s%06d", strings.ReplaceAll(strings.Split(req.DueDate, " ")[0], "-", ""), time.Now().Unix()%1000000)

	_, err = tx.Exec(`
		INSERT INTO work_orders (
			id, order_no, status, version, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_content, leak_type, leak_location,
			report_evidence, report_by, report_verified, current_handler
		) VALUES (?, ?, 'pending_review', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002')
	`, id, orderNo, req.DueDate,
		req.CustomerName, req.CustomerPhone, req.CustomerAddress,
		req.ReportSource, req.ReportContent, req.LeakType, req.LeakLocation,
		evidenceToJSON(req.ReportEvidence), user.ID)

	if err != nil {
		return nil, err
	}

	_ = createProcessingRecord(tx, id, "create", string(models.ModuleReport), "", "pending_review", user, nil, "创建工单")
	_ = createAuditNote(tx, id, "工单已创建，待抄表主管审核", user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	return s.GetDetail(id, user)
}

func (s *WorkOrderService) UpdateReport(id string, req *models.ReportUpdate, user *models.User) (*models.WorkOrder, error) {
	wo, err := s.GetDetail(id, user)
	if err != nil {
		return nil, err
	}

	if !wo.CanEdit {
		return nil, fmt.Errorf("当前状态不允许编辑报漏报修信息")
	}

	if wo.Version > 1 && user.Role != models.RoleWindowStaff {
		return nil, fmt.Errorf("仅窗口人员可修改报漏报修信息")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE work_orders SET
			report_source = ?, report_content = ?, leak_type = ?, leak_location = ?,
			report_evidence = ?, report_verified = 1, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, req.ReportSource, req.ReportContent, req.LeakType, req.LeakLocation,
		evidenceToJSON(req.ReportEvidence), id)

	if err != nil {
		return nil, err
	}

	_ = createProcessingRecord(tx, id, "update_report", string(models.ModuleReport), string(wo.Status), string(wo.Status), user, req.ReportEvidence, "更新报漏报修信息")
	_ = createAuditNote(tx, id, "报漏报修信息已更新", user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	return s.GetDetail(id, user)
}

func (s *WorkOrderService) UpdateDispatch(id string, req *models.DispatchUpdate, user *models.User) (*models.WorkOrder, error) {
	wo, err := s.GetDetail(id, user)
	if err != nil {
		return nil, err
	}

	if !wo.CanEdit {
		return nil, fmt.Errorf("当前状态不允许编辑抢修派单信息")
	}

	if user.Role != models.RoleMeterSupervisor && user.Role != models.RoleWindowStaff {
		return nil, fmt.Errorf("仅抄表主管或窗口人员可修改抢修派单信息")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE work_orders SET
			repair_team = ?, repair_content = ?, material_used = ?,
			repair_evidence = ?, cost_amount = ?, dispatch_verified = 1,
			dispatch_person = ?, dispatch_time = CURRENT_TIMESTAMP,
			version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, req.RepairTeam, req.RepairContent, req.MaterialUsed,
		evidenceToJSON(req.RepairEvidence), req.CostAmount, user.ID, id)

	if err != nil {
		return nil, err
	}

	_ = createProcessingRecord(tx, id, "update_dispatch", string(models.ModuleDispatch), string(wo.Status), string(wo.Status), user, req.RepairEvidence, "更新抢修派单信息")
	_ = createAuditNote(tx, id, "抢修派单信息已更新", user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	return s.GetDetail(id, user)
}

func (s *WorkOrderService) UpdateVisit(id string, req *models.VisitUpdate, user *models.User) (*models.WorkOrder, error) {
	wo, err := s.GetDetail(id, user)
	if err != nil {
		return nil, err
	}

	if !wo.CanEdit {
		return nil, fmt.Errorf("当前状态不允许编辑用户回访信息")
	}

	if user.Role != models.RoleBusinessManager && user.Role != models.RoleMeterSupervisor {
		return nil, fmt.Errorf("仅营业经理或抄表主管可修改用户回访信息")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE work_orders SET
			visit_result = ?, customer_satisfaction = ?, visit_evidence = ?,
			visit_verified = 1, visit_person = ?, visit_time = CURRENT_TIMESTAMP,
			version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, req.VisitResult, req.CustomerSatisfaction, evidenceToJSON(req.VisitEvidence), user.ID, id)

	if err != nil {
		return nil, err
	}

	_ = createProcessingRecord(tx, id, "update_visit", string(models.ModuleVisit), string(wo.Status), string(wo.Status), user, req.VisitEvidence, "更新用户回访信息")
	_ = createAuditNote(tx, id, "用户回访信息已更新", user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	return s.GetDetail(id, user)
}

func (s *WorkOrderService) UpdateStatus(req *models.StatusUpdateRequest, user *models.User) (*models.WorkOrder, error) {
	wo, err := s.GetDetail(req.WorkOrderID, user)
	if err != nil {
		return nil, err
	}

	if wo.Version != req.Version {
		_ = createException(nil, wo.ID, "", models.ExceptionVersionConflict, "VERSION_MISMATCH",
			fmt.Sprintf("版本冲突：当前版本为%d，提交版本为%d", wo.Version, req.Version), "status", user)
		return nil, fmt.Errorf("版本冲突：该工单已被其他操作更新，请刷新后重试")
	}

	if wo.CurrentHandler != user.ID {
		if !(user.Role == models.RoleBusinessManager && req.TargetStatus == models.StatusReviewPassed) {
			_ = createException(nil, wo.ID, "", models.ExceptionPermission, "PERMISSION_DENIED",
				fmt.Sprintf("当前用户%s不是该工单的处理人%s", user.ID, wo.CurrentHandler), "status", user)
			return nil, fmt.Errorf("当前用户不是该工单的处理人")
		}
	}

	if err = validateStatusTransition(wo.Status, req.TargetStatus, user); err != nil {
		_ = createException(nil, wo.ID, "", models.ExceptionStatusConflict, "INVALID_TRANSITION",
			err.Error(), "status", user)
		return nil, err
	}

	if req.TargetStatus == models.StatusReviewPassed || req.TargetStatus == models.StatusSynced {
		complete, missing := checkMaterialsComplete(wo)
		if !complete {
			for _, m := range missing {
				module := strings.ToLower(m)
				code := fmt.Sprintf("MISSING_%s", strings.ToUpper(strings.ReplaceAll(m, "抢修派单", "dispatch")))
				code = strings.ReplaceAll(code, "MISSING_报漏报修", "MISSING_REPORT")
				code = strings.ReplaceAll(code, "MISSING_用户回访", "MISSING_VISIT")
				_ = createException(nil, wo.ID, "", models.ExceptionMissingMaterial, code,
					fmt.Sprintf("缺少%s信息，请补全后再提交", m), module, user)
			}
			return nil, fmt.Errorf("材料不齐全，缺少：%s", strings.Join(missing, "、"))
		}

		requiredEvidence := map[string][]string{
			"report":   {"photo", "video"},
			"dispatch": {"photo", "receipt"},
			"visit":    {"signature", "audio"},
		}

		allEvidenceOK := true
		for module, types := range requiredEvidence {
			var evidence []models.EvidenceItem
			switch module {
			case "report":
				evidence = wo.ReportEvidence
			case "dispatch":
				evidence = wo.RepairEvidence
			case "visit":
				evidence = wo.VisitEvidence
			}
			missing, ok := checkEvidenceExists(evidence, types)
			if !ok {
				allEvidenceOK = false
				_ = createException(nil, wo.ID, "", models.ExceptionMissingEvidence,
					fmt.Sprintf("MISSING_%s_EVIDENCE", strings.ToUpper(module)),
					fmt.Sprintf("%s缺少必要证据：%s", models.Module(module).Name(), strings.Join(missing, "、")),
					module, user)
			}
		}

		if !allEvidenceOK {
			return nil, fmt.Errorf("证据不齐全，请补全各模块的必要证据")
		}
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	nextHandler := ""
	switch req.TargetStatus {
	case models.StatusPendingReview:
		nextHandler = "user-002"
	case models.StatusReviewPassed:
		nextHandler = "user-003"
	case models.StatusReturned:
		nextHandler = "user-001"
	case models.StatusSynced:
		nextHandler = ""
	}

	_, err = tx.Exec(`
		UPDATE work_orders SET
			status = ?, version = version + 1, current_handler = NULLIF(?, ''), updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, req.TargetStatus, nextHandler, req.WorkOrderID, req.Version)

	if err != nil {
		return nil, err
	}

	action := "status_update"
	switch req.TargetStatus {
	case models.StatusReviewPassed:
		action = "approve"
	case models.StatusSynced:
		action = "confirm"
	case models.StatusReturned:
		action = "return"
	case models.StatusRejected:
		action = "reject"
	}

	module := ""
	if user.Role == models.RoleMeterSupervisor {
		module = string(models.ModuleDispatch)
	} else if user.Role == models.RoleBusinessManager {
		module = string(models.ModuleVisit)
	}

	_ = createProcessingRecord(tx, wo.ID, action, module, string(wo.Status), string(req.TargetStatus), user, nil, req.Reason)
	_ = createAuditNote(tx, wo.ID, fmt.Sprintf("状态从%s变更为%s：%s", wo.Status.Name(), req.TargetStatus.Name(), req.Reason), user)

	if req.AuditNote != "" {
		_ = createAuditNote(tx, wo.ID, req.AuditNote, user)
	}

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	return s.GetDetail(req.WorkOrderID, user)
}

func (s *WorkOrderService) BatchUpdateStatus(req *models.BatchStatusRequest, user *models.User) (*models.BatchResult, error) {
	result := &models.BatchResult{
		Total: len(req.WorkOrderIDs),
		Items: []models.BatchResultItem{},
	}

	for _, woID := range req.WorkOrderIDs {
		item := models.BatchResultItem{ID: woID}

		var orderNo string
		database.DB.QueryRow("SELECT order_no FROM work_orders WHERE id = ?", woID).Scan(&orderNo)
		item.OrderNo = orderNo

		statusReq := &models.StatusUpdateRequest{
			WorkOrderID:  woID,
			TargetStatus: req.TargetStatus,
			Version:      0,
			Reason:       req.Reason,
		}

		var currentVersion int
		err := database.DB.QueryRow("SELECT version FROM work_orders WHERE id = ?", woID).Scan(&currentVersion)
		if err != nil {
			item.Success = false
			item.Message = "工单不存在"
			item.ExceptionCode = "NOT_FOUND"
			result.Items = append(result.Items, item)
			result.Fail++
			continue
		}
		statusReq.Version = currentVersion

		_, err = s.UpdateStatus(statusReq, user)
		if err != nil {
			item.Success = false
			item.Message = err.Error()

			errMsg := err.Error()
			switch {
			case strings.Contains(errMsg, "版本冲突"):
				item.ExceptionCode = "VERSION_MISMATCH"
			case strings.Contains(errMsg, "材料不齐全"):
				item.ExceptionCode = "MISSING_MATERIAL"
			case strings.Contains(errMsg, "证据不齐全"):
				item.ExceptionCode = "MISSING_EVIDENCE"
			case strings.Contains(errMsg, "不允许转换") || strings.Contains(errMsg, "无法从状态"):
				item.ExceptionCode = "INVALID_TRANSITION"
			case strings.Contains(errMsg, "不是该工单的处理人"):
				item.ExceptionCode = "PERMISSION_DENIED"
			case strings.Contains(errMsg, "无状态转换权限"):
				item.ExceptionCode = "ROLE_UNAUTHORIZED"
			case strings.Contains(errMsg, "工单不存在"):
				item.ExceptionCode = "NOT_FOUND"
			default:
				item.ExceptionCode = "UNKNOWN_ERROR"
			}

			result.Items = append(result.Items, item)
			result.Fail++
			continue
		}

		item.Success = true
		item.Message = "操作成功"
		result.Items = append(result.Items, item)
		result.Success++
	}

	return result, nil
}

func (s *WorkOrderService) GetStats(user *models.User) (*models.WorkOrderStat, error) {
	where := "1=1"
	args := []interface{}{}

	if user.Role == models.RoleMeterSupervisor {
		where = "current_handler = ?"
		args = append(args, user.ID)
	} else if user.Role == models.RoleWindowStaff {
		where = "report_by = ?"
		args = append(args, user.ID)
	}

	var stat models.WorkOrderStat

	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND status = 'pending_review'", where), args...).Scan(&stat.PendingReview)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND status = 'review_passed'", where), args...).Scan(&stat.ReviewPassed)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND status = 'synced'", where), args...).Scan(&stat.Synced)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND status = 'returned'", where), args...).Scan(&stat.Returned)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND is_overdue = 1", where), args...).Scan(&stat.Overdue)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s AND is_timeout = 1", where), args...).Scan(&stat.Timeout)
	database.DB.QueryRow(fmt.Sprintf("SELECT COUNT(*) FROM work_orders WHERE %s", where), args...).Scan(&stat.Total)

	return &stat, nil
}

func (s *WorkOrderService) getExceptions(woID string) ([]models.ExceptionReason, error) {
	rows, err := database.DB.Query(`
		SELECT id, work_order_id, batch_id, exception_type, exception_code, reason, module,
		       handler, handler_role, is_resolved, resolved_at, created_at
		FROM exception_reasons WHERE work_order_id = ? ORDER BY created_at DESC
	`, woID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	exceptions := []models.ExceptionReason{}
	for rows.Next() {
		var e models.ExceptionReason
		var batchID, handler, handlerRole, resolvedAt database_sql.NullString
		err := rows.Scan(&e.ID, &e.WorkOrderID, &batchID, &e.ExceptionType, &e.ExceptionCode,
			&e.Reason, &e.Module, &handler, &handlerRole, &e.IsResolved, &resolvedAt, &e.CreatedAt)
		if err != nil {
			continue
		}
		e.BatchID = batchID.String
		e.Handler = handler.String
		e.HandlerName = GetUserNameByID(handler.String)
		e.HandlerRole = handlerRole.String
		e.ResolvedAt = resolvedAt.String
		exceptions = append(exceptions, e)
	}
	return exceptions, nil
}

func (s *WorkOrderService) getRecords(woID string) ([]models.ProcessingRecord, error) {
	rows, err := database.DB.Query(`
		SELECT id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks, created_at
		FROM processing_records WHERE work_order_id = ? ORDER BY created_at DESC
	`, woID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := []models.ProcessingRecord{}
	for rows.Next() {
		var r models.ProcessingRecord
		err := rows.Scan(&r.ID, &r.WorkOrderID, &r.Action, &r.Module, &r.FromStatus, &r.ToStatus,
			&r.Operator, &r.OperatorRole, &r.Remarks, &r.CreatedAt)
		if err != nil {
			continue
		}
		r.OperatorName = GetUserNameByID(r.Operator)
		r.OperatorRoleName = models.Role(r.OperatorRole).Name()
		records = append(records, r)
	}
	return records, nil
}

func (s *WorkOrderService) getAuditNotes(woID string) ([]models.AuditNote, error) {
	rows, err := database.DB.Query(`
		SELECT id, work_order_id, note, operator, operator_role, created_at
		FROM audit_notes WHERE work_order_id = ? ORDER BY created_at DESC
	`, woID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	notes := []models.AuditNote{}
	for rows.Next() {
		var n models.AuditNote
		err := rows.Scan(&n.ID, &n.WorkOrderID, &n.Note, &n.Operator, &n.OperatorRole, &n.CreatedAt)
		if err != nil {
			continue
		}
		n.OperatorName = GetUserNameByID(n.Operator)
		n.OperatorRoleName = models.Role(n.OperatorRole).Name()
		notes = append(notes, n)
	}
	return notes, nil
}

func (s *WorkOrderService) getAttachments(woID string) ([]models.Attachment, error) {
	rows, err := database.DB.Query(`
		SELECT id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by, uploaded_at
		FROM attachments WHERE work_order_id = ? ORDER BY uploaded_at DESC
	`, woID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	atts := []models.Attachment{}
	for rows.Next() {
		var a models.Attachment
		err := rows.Scan(&a.ID, &a.WorkOrderID, &a.Module, &a.FileName, &a.FilePath, &a.FileType, &a.FileSize, &a.UploadedBy, &a.UploadedAt)
		if err != nil {
			continue
		}
		a.UploadedByName = GetUserNameByID(a.UploadedBy)
		atts = append(atts, a)
	}
	return atts, nil
}
