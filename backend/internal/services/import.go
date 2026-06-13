package services

import (
	database_sql "database/sql"
	"fmt"
	"strings"
	"time"

	"water-workorder/internal/database"
	"water-workorder/internal/models"
)

type ImportService struct{}

func NewImportService() *ImportService {
	return &ImportService{}
}

func createFailedItem(tx *database_sql.Tx, batchID string, item *models.WorkOrderImportItem, errorCode, reason string, user *models.User) error {
	_, err := tx.Exec(`
		INSERT INTO import_failed_items (id, batch_id, ledger_no, order_no, source_system, original_data, error_code, reason)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, newID(), batchID, item.LedgerNo, item.OrderNo, item.SourceSystem, item.OriginalData, errorCode, reason)
	return err
}

func (s *ImportService) Import(req *models.ImportRequest, user *models.User) (*models.BatchResult, error) {
	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	batchID := newID()
	batchNo := fmt.Sprintf("BATCH%s%06d", time.Now().Format("20060102"), time.Now().Unix()%1000000)

	_, err = tx.Exec(`
		INSERT INTO import_batches (id, batch_no, source, total_count, imported_by, remarks)
		VALUES (?, ?, ?, ?, ?, ?)
	`, batchID, batchNo, req.Source, len(req.Items), user.ID, req.Remarks)

	if err != nil {
		return nil, err
	}

	_ = createBatchAuditNote(tx, batchID, fmt.Sprintf("批次导入开始：共%d条数据", len(req.Items)), user)

	result := &models.BatchResult{
		BatchID: batchID,
		Total:   len(req.Items),
		Items:   []models.BatchResultItem{},
	}

	existingLedgers := make(map[string]bool)
	existingOrders := make(map[string]bool)

	rows, _ := tx.Query("SELECT ledger_no FROM offline_ledgers")
	for rows.Next() {
		var l string
		rows.Scan(&l)
		existingLedgers[l] = true
	}
	rows.Close()

	rows, _ = tx.Query("SELECT order_no FROM work_orders")
	for rows.Next() {
		var o string
		rows.Scan(&o)
		existingOrders[o] = true
	}
	rows.Close()

	successCount := 0
	failCount := 0

	for idx, item := range req.Items {
		res := models.BatchResultItem{
			ID:      item.LedgerNo,
			OrderNo: item.OrderNo,
		}

		if strings.Contains(item.OriginalData, "overwrite=true") || strings.Contains(item.OriginalData, "force=true") {
			res.Success = false
			res.Message = "覆盖请求被拦截：不允许覆盖已有数据"
			res.ExceptionCode = "OVERWRITE_BLOCKED"
			_ = createException(tx, "", batchID, models.ExceptionImportConflict, "OVERWRITE_BLOCKED",
				res.Message, "import", user)
			_ = createFailedItem(tx, batchID, &item, "OVERWRITE_BLOCKED", res.Message, user)
			_ = createBatchAuditNote(tx, batchID, res.Message, user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		if existingLedgers[item.LedgerNo] {
			res.Success = false
			res.Message = fmt.Sprintf("离线台账%s已存在，重复回填被拦截", item.LedgerNo)
			res.ExceptionCode = "DUPLICATE_LEDGER"
			_ = createException(tx, "", batchID, models.ExceptionDuplicate, "DUPLICATE_LEDGER",
				res.Message, "import", user)
			_ = createFailedItem(tx, batchID, &item, "DUPLICATE_LEDGER", res.Message, user)
			_ = createBatchAuditNote(tx, batchID, fmt.Sprintf("批次导入失败：台账号%s重复回填被拦截", item.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		if existingOrders[item.OrderNo] {
			res.Success = false
			res.Message = fmt.Sprintf("工单号%s已存在，线上线下冲突被拦截", item.OrderNo)
			res.ExceptionCode = "ONLINE_OFFLINE_CONFLICT"
			_ = createException(tx, "", batchID, models.ExceptionOnlineOffline, "ONLINE_OFFLINE_CONFLICT",
				res.Message, "import", user)
			_ = createFailedItem(tx, batchID, &item, "ONLINE_OFFLINE_CONFLICT", res.Message, user)
			_ = createBatchAuditNote(tx, batchID, fmt.Sprintf("批次导入失败：工单号%s线上线下冲突被拦截", item.OrderNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		ledgerID := newID()
		woID := newID()
		orderNo := item.OrderNo
		if orderNo == "" {
			orderNo = fmt.Sprintf("WO%s%06d", strings.ReplaceAll(strings.Split(item.DueDate, " ")[0], "-", ""), idx+1)
		}

		importDiff := fmt.Sprintf("导入差异：来源系统=%s，原始数据=%v", item.SourceSystem, item.OriginalData)

		_, err = tx.Exec(`
			INSERT INTO work_orders (
				id, order_no, status, version, is_overdue, is_timeout, due_date,
				customer_name, customer_phone, customer_address,
				report_source, report_content, leak_type, leak_location,
				report_by, report_verified, current_handler,
				batch_id
			) VALUES (?, ?, 'pending_review', 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002', ?)
		`, woID, orderNo, item.DueDate,
			item.CustomerName, item.CustomerPhone, item.CustomerAddress,
			item.ReportSource, item.ReportContent, item.LeakType, item.LeakLocation,
			user.ID, batchID)

		if err != nil {
			res.Success = false
			res.Message = "工单创建失败：" + err.Error()
			res.ExceptionCode = "ORDER_CREATE_ERROR"
			_ = createFailedItem(tx, batchID, &item, "ORDER_CREATE_ERROR", res.Message, user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		_, err = tx.Exec(`
			INSERT INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, ledgerID, batchID, item.LedgerNo, item.SourceSystem, item.OriginalData, importDiff, woID)

		if err != nil {
			res.Success = false
			res.Message = "台账创建失败：" + err.Error()
			res.ExceptionCode = "LEDGER_CREATE_ERROR"
			_ = createFailedItem(tx, batchID, &item, "LEDGER_CREATE_ERROR", res.Message, user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		_, _ = tx.Exec(`UPDATE work_orders SET ledger_id = ? WHERE id = ?`, ledgerID, woID)

		_ = createProcessingRecord(tx, woID, "import_create", string(models.ModuleReport), "", "pending_review", user, nil,
			fmt.Sprintf("批次导入创建工单：批次号=%s，台账号=%s", batchNo, item.LedgerNo))
		_ = createAuditNote(tx, woID, fmt.Sprintf("从批次%s导入创建，台账号%s", batchNo, item.LedgerNo), user)

		existingLedgers[item.LedgerNo] = true
		existingOrders[orderNo] = true

		res.Success = true
		res.Message = "导入成功"
		result.Items = append(result.Items, res)
		successCount++
	}

	_, err = tx.Exec(`
		UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?
	`, successCount, failCount, batchID)

	if err != nil {
		return nil, err
	}

	_ = createBatchAuditNote(tx, batchID, fmt.Sprintf("批次导入完成：成功%d条，失败%d条", successCount, failCount), user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	result.Success = successCount
	result.Fail = failCount

	return result, nil
}

func (s *ImportService) GetBatchList(user *models.User) ([]map[string]interface{}, error) {
	rows, err := database.DB.Query(`
		SELECT ib.id, ib.batch_no, ib.source, ib.total_count, ib.success_count, ib.fail_count,
		       ib.imported_at, ib.remarks, u.name as imported_by_name
		FROM import_batches ib
		LEFT JOIN users u ON ib.imported_by = u.id
		ORDER BY ib.imported_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	batches := []map[string]interface{}{}
	for rows.Next() {
		var id, batchNo, source, remarks, importedByName, importedAt string
		var total, success, fail int
		err := rows.Scan(&id, &batchNo, &source, &total, &success, &fail, &importedAt, &remarks, &importedByName)
		if err != nil {
			continue
		}
		batches = append(batches, map[string]interface{}{
			"id":               id,
			"batchNo":          batchNo,
			"source":           source,
			"totalCount":       total,
			"successCount":     success,
			"failCount":        fail,
			"importedAt":       importedAt,
			"remarks":          remarks,
			"importedByName":   importedByName,
		})
	}
	return batches, nil
}

func (s *ImportService) GetLedgerList(batchID string, user *models.User) ([]map[string]interface{}, error) {
	where := "1=1"
	args := []interface{}{}
	if batchID != "" {
		where = "ol.batch_id = ?"
		args = append(args, batchID)
	}

	rows, err := database.DB.Query(fmt.Sprintf(`
		SELECT ol.id, ol.ledger_no, ol.source_system, ol.import_diff, ol.work_order_id, ol.created_at,
		       wo.order_no, wo.status, ib.batch_no
		FROM offline_ledgers ol
		LEFT JOIN work_orders wo ON ol.work_order_id = wo.id
		LEFT JOIN import_batches ib ON ol.batch_id = ib.id
		WHERE %s
		ORDER BY ol.created_at DESC
	`, where), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ledgers := []map[string]interface{}{}
	for rows.Next() {
		var id, ledgerNo, sourceSystem, importDiff, workOrderID, createdAt, orderNo, status, batchNo database_sql.NullString
		err := rows.Scan(&id, &ledgerNo, &sourceSystem, &importDiff, &workOrderID, &createdAt, &orderNo, &status, &batchNo)
		if err != nil {
			continue
		}
		statusName := ""
		if status.Valid {
			statusName = models.Status(status.String).Name()
		}
		ledgers = append(ledgers, map[string]interface{}{
			"id":           id.String,
			"ledgerNo":     ledgerNo.String,
			"sourceSystem": sourceSystem.String,
			"importDiff":   importDiff.String,
			"workOrderId":  workOrderID.String,
			"createdAt":    createdAt.String,
			"orderNo":      orderNo.String,
			"status":       status.String,
			"statusName":   statusName,
			"batchNo":      batchNo.String,
		})
	}
	return ledgers, nil
}

func (s *ImportService) GetBatchDetail(batchID string, user *models.User) (*models.BatchDetail, error) {
	batch := &models.BatchDetail{}
	var importedBy, importedAt, remarks database_sql.NullString
	var totalCount, successCount, failCount database_sql.NullInt64

	err := database.DB.QueryRow(`
		SELECT ib.id, ib.batch_no, ib.source, ib.total_count, ib.success_count, ib.fail_count,
		       ib.imported_at, ib.remarks, ib.imported_by, u.name
		FROM import_batches ib
		LEFT JOIN users u ON ib.imported_by = u.id
		WHERE ib.id = ?
	`, batchID).Scan(&batch.ID, &batch.BatchNo, &batch.Source, &totalCount, &successCount,
		&failCount, &importedAt, &remarks, &importedBy, &batch.ImportedByName)

	if err != nil {
		return nil, err
	}

	batch.TotalCount = int(totalCount.Int64)
	batch.SuccessCount = int(successCount.Int64)
	batch.FailCount = int(failCount.Int64)
	batch.ImportedAt = importedAt.String
	batch.Remarks = remarks.String
	batch.ImportedBy = importedBy.String

	ledgerRows, err := database.DB.Query(`
		SELECT ol.id, ol.ledger_no, ol.source_system, ol.import_diff, ol.work_order_id, ol.created_at,
		       wo.order_no, wo.status
		FROM offline_ledgers ol
		LEFT JOIN work_orders wo ON ol.work_order_id = wo.id
		WHERE ol.batch_id = ?
		ORDER BY ol.created_at DESC
	`, batchID)
	if err != nil {
		return nil, err
	}
	defer ledgerRows.Close()

	ledgers := []models.LedgerDetail{}
	for ledgerRows.Next() {
		var l models.LedgerDetail
		var orderNo, status, workOrderID database_sql.NullString
		err := ledgerRows.Scan(&l.ID, &l.LedgerNo, &l.SourceSystem, &l.ImportDiff,
			&workOrderID, &l.CreatedAt, &orderNo, &status)
		if err != nil {
			continue
		}
		l.OrderNo = orderNo.String
		l.WorkOrderID = workOrderID.String
		l.Status = status.String
		l.StatusName = models.Status(status.String).Name()
		l.Success = workOrderID.Valid && workOrderID.String != ""
		ledgers = append(ledgers, l)
	}
	batch.Ledgers = ledgers

	exRows, err := database.DB.Query(`
		SELECT er.id, er.exception_type, er.exception_code, er.reason, er.module,
		       er.handler, er.is_resolved, er.created_at, u.name
		FROM exception_reasons er
		LEFT JOIN users u ON er.handler = u.id
		WHERE er.batch_id = ?
		ORDER BY er.created_at DESC
	`, batchID)
	if err != nil {
		return nil, err
	}
	defer exRows.Close()

	exceptions := []models.ExceptionReason{}
	for exRows.Next() {
		var e models.ExceptionReason
		var handler database_sql.NullString
		var handlerName database_sql.NullString
		err := exRows.Scan(&e.ID, &e.ExceptionType, &e.ExceptionCode, &e.Reason, &e.Module,
			&handler, &e.IsResolved, &e.CreatedAt, &handlerName)
		if err != nil {
			continue
		}
		e.Handler = handler.String
		e.HandlerName = handlerName.String
		e.BatchID = batchID
		exceptions = append(exceptions, e)
	}
	batch.Exceptions = exceptions

	auditRows, err := database.DB.Query(`
		SELECT an.id, an.note, an.operator, an.operator_role, an.created_at, u.name
		FROM audit_notes an
		LEFT JOIN users u ON an.operator = u.id
		WHERE an.batch_id = ?
		ORDER BY an.created_at ASC
	`, batchID)
	if err != nil {
		return nil, err
	}
	defer auditRows.Close()

	auditNotes := []models.AuditNote{}
	for auditRows.Next() {
		var a models.AuditNote
		var operator database_sql.NullString
		var operatorRole database_sql.NullString
		var operatorName database_sql.NullString
		err := auditRows.Scan(&a.ID, &a.Note, &operator, &operatorRole, &a.CreatedAt, &operatorName)
		if err != nil {
			continue
		}
		a.Operator = operator.String
		a.OperatorName = operatorName.String
		a.OperatorRole = operatorRole.String
		a.OperatorRoleName = models.Role(a.OperatorRole).Name()
		a.BatchID = batchID
		auditNotes = append(auditNotes, a)
	}
	batch.AuditNotes = auditNotes

	failedRows, err := database.DB.Query(`
		SELECT id, ledger_no, order_no, source_system, original_data, error_code, reason,
		       retry_status, retry_count, last_retry_at, created_at
		FROM import_failed_items
		WHERE batch_id = ?
		ORDER BY created_at DESC
	`, batchID)
	if err != nil {
		return nil, err
	}
	defer failedRows.Close()

	failedItems := []models.ImportFailedItem{}
	for failedRows.Next() {
		var f models.ImportFailedItem
		var orderNo, sourceSystem, originalData database_sql.NullString
		var lastRetryAt database_sql.NullString
		var retryCount database_sql.NullInt64
		err := failedRows.Scan(&f.ID, &f.LedgerNo, &orderNo, &sourceSystem, &originalData,
			&f.ErrorCode, &f.Reason, &f.RetryStatus, &retryCount, &lastRetryAt, &f.CreatedAt)
		if err != nil {
			continue
		}
		f.BatchID = batchID
		f.OrderNo = orderNo.String
		f.SourceSystem = sourceSystem.String
		f.OriginalData = originalData.String
		f.RetryCount = int(retryCount.Int64)
		f.LastRetryAt = lastRetryAt.String
		switch f.RetryStatus {
		case "pending":
			f.RetryStatusName = "待重试"
		case "retrying":
			f.RetryStatusName = "重试中"
		case "succeeded":
			f.RetryStatusName = "重成功"
		case "failed":
			f.RetryStatusName = "重失败"
		}
		failedItems = append(failedItems, f)
	}
	batch.FailedItems = failedItems

	return batch, nil
}

func (s *ImportService) RetryItems(req *models.RetryRequest, user *models.User) (*models.RetryResult, error) {
	if user.Role != models.RoleWindowStaff && user.Role != models.RoleMeterSupervisor {
		return nil, fmt.Errorf("当前角色无重试权限，仅窗口人员和抄表主管可操作")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	where := "batch_id = ? AND retry_status IN ('pending', 'failed')"
	args := []interface{}{req.BatchID}

	if len(req.ItemIDs) > 0 {
		placeholders := make([]string, len(req.ItemIDs))
		for i, id := range req.ItemIDs {
			placeholders[i] = "?"
			args = append(args, id)
		}
		where += fmt.Sprintf(" AND id IN (%s)", strings.Join(placeholders, ","))
	}

	if len(req.ErrorCodes) > 0 {
		placeholders := make([]string, len(req.ErrorCodes))
		for i, code := range req.ErrorCodes {
			placeholders[i] = "?"
			args = append(args, code)
		}
		where += fmt.Sprintf(" AND error_code IN (%s)", strings.Join(placeholders, ","))
	}

	query := fmt.Sprintf(`
		SELECT id, ledger_no, order_no, source_system, original_data, error_code, reason
		FROM import_failed_items
		WHERE %s
		ORDER BY created_at ASC
	`, where)

	rows, err := tx.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	type failedItem struct {
		ID           string
		LedgerNo     string
		OrderNo      string
		SourceSystem string
		OriginalData string
		ErrorCode    string
		Reason       string
	}

	var items []failedItem
	for rows.Next() {
		var fi failedItem
		var orderNo, sourceSystem, originalData database_sql.NullString
		err := rows.Scan(&fi.ID, &fi.LedgerNo, &orderNo, &sourceSystem, &originalData, &fi.ErrorCode, &fi.Reason)
		if err != nil {
			continue
		}
		fi.OrderNo = orderNo.String
		fi.SourceSystem = sourceSystem.String
		fi.OriginalData = originalData.String
		items = append(items, fi)
	}

	if len(items) == 0 {
		return &models.RetryResult{Total: 0, Success: 0, Fail: 0, Items: []models.BatchResultItem{}}, nil
	}

	_, _ = tx.Exec(fmt.Sprintf(`
		UPDATE import_failed_items SET retry_status = 'retrying', retry_count = retry_count + 1, last_retry_at = CURRENT_TIMESTAMP
		WHERE %s
	`, where), args...)

	_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("开始重试%d条失败项", len(items)), user)

	existingLedgers := make(map[string]bool)
	existingOrders := make(map[string]bool)

	lrows, _ := tx.Query("SELECT ledger_no FROM offline_ledgers")
	for lrows.Next() {
		var l string
		lrows.Scan(&l)
		existingLedgers[l] = true
	}
	lrows.Close()

	orows, _ := tx.Query("SELECT order_no FROM work_orders")
	for orows.Next() {
		var o string
		orows.Scan(&o)
		existingOrders[o] = true
	}
	orows.Close()

	result := &models.RetryResult{
		Total: len(items),
		Items: []models.BatchResultItem{},
	}
	successCount := 0
	failCount := 0

	for _, fi := range items {
		res := models.BatchResultItem{
			ID:      fi.LedgerNo,
			OrderNo: fi.OrderNo,
		}

		if fi.ErrorCode == "DUPLICATE_LEDGER" && existingLedgers[fi.LedgerNo] {
			res.Success = false
			res.Message = fmt.Sprintf("重试失败：离线台账%s仍存在，重复回填被拦截", fi.LedgerNo)
			res.ExceptionCode = "DUPLICATE_LEDGER"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，DUPLICATE_LEDGER，台账仍存在", fi.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		if fi.ErrorCode == "ONLINE_OFFLINE_CONFLICT" && existingOrders[fi.OrderNo] {
			res.Success = false
			res.Message = fmt.Sprintf("重试失败：工单号%s仍存在，线上线下冲突被拦截", fi.OrderNo)
			res.ExceptionCode = "ONLINE_OFFLINE_CONFLICT"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，ONLINE_OFFLINE_CONFLICT，工单号%s仍存在", fi.LedgerNo, fi.OrderNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		if fi.ErrorCode == "OVERWRITE_BLOCKED" && (strings.Contains(fi.OriginalData, "overwrite=true") || strings.Contains(fi.OriginalData, "force=true")) {
			res.Success = false
			res.Message = "重试失败：覆盖请求仍被拦截，需先移除覆盖参数"
			res.ExceptionCode = "OVERWRITE_BLOCKED"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，OVERWRITE_BLOCKED，原始数据仍含覆盖参数", fi.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		if existingLedgers[fi.LedgerNo] || existingOrders[fi.OrderNo] {
			res.Success = false
			res.Message = fmt.Sprintf("重试失败：台账%s或工单%s仍已存在", fi.LedgerNo, fi.OrderNo)
			res.ExceptionCode = "RETRY_CONFLICT"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，RETRY_CONFLICT，台账或工单仍存在", fi.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		ledgerID := newID()
		woID := newID()
		orderNo := fi.OrderNo
		if orderNo == "" {
			orderNo = fmt.Sprintf("WO%s%06d", time.Now().Format("20060102"), len(result.Items)+1)
		}

		importDiff := fmt.Sprintf("重试导入：来源系统=%s，原始数据=%v", fi.SourceSystem, fi.OriginalData)

		_, err = tx.Exec(`
			INSERT INTO work_orders (
				id, order_no, status, version, is_overdue, is_timeout, due_date,
				customer_name, customer_phone, customer_address,
				report_source, report_content, leak_type, leak_location,
				report_by, report_verified, current_handler, batch_id
			) SELECT ?, ?, 'pending_review', 1, 0, 0, ?,
				json_extract(original_data, '$.customerName'),
				json_extract(original_data, '$.customerPhone'),
				json_extract(original_data, '$.customerAddress'),
				json_extract(original_data, '$.reportSource'),
				json_extract(original_data, '$.reportContent'),
				json_extract(original_data, '$.leakType'),
				json_extract(original_data, '$.leakLocation'),
				?, 1, 'user-002', ?
			FROM import_failed_items WHERE id = ?
		`, woID, orderNo, time.Now().Format("2006-01-02 18:00:00"),
			user.ID, req.BatchID, fi.ID)

		if err != nil {
			res.Success = false
			res.Message = "重试工单创建失败：" + err.Error()
			res.ExceptionCode = "ORDER_CREATE_ERROR"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，ORDER_CREATE_ERROR", fi.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		_, err = tx.Exec(`
			INSERT INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, ledgerID, req.BatchID, fi.LedgerNo, fi.SourceSystem, fi.OriginalData, importDiff, woID)

		if err != nil {
			res.Success = false
			res.Message = "重试台账创建失败：" + err.Error()
			res.ExceptionCode = "LEDGER_CREATE_ERROR"
			_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'failed', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)
			_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重失败：台账号%s，LEDGER_CREATE_ERROR", fi.LedgerNo), user)
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		_, _ = tx.Exec(`UPDATE work_orders SET ledger_id = ? WHERE id = ?`, ledgerID, woID)
		_, _ = tx.Exec(`UPDATE import_failed_items SET retry_status = 'succeeded', last_retry_at = CURRENT_TIMESTAMP WHERE id = ?`, fi.ID)

		_ = createProcessingRecord(tx, woID, "import_retry", string(models.ModuleReport), "", "pending_review", user, nil,
			fmt.Sprintf("重试导入成功：批次号=%s，台账号=%s", req.BatchID, fi.LedgerNo))
		_ = createAuditNote(tx, woID, fmt.Sprintf("从批次%s重试导入成功，台账号%s", req.BatchID, fi.LedgerNo), user)
		_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重成功：台账号%s，错误码=%s，已创建工单和台账", fi.LedgerNo, fi.ErrorCode), user)

		existingLedgers[fi.LedgerNo] = true
		existingOrders[orderNo] = true

		res.Success = true
		res.Message = "重试成功"
		result.Items = append(result.Items, res)
		successCount++
	}

	var totalSuccess, totalFail database_sql.NullInt64
	_ = tx.QueryRow(`SELECT success_count, fail_count FROM import_batches WHERE id = ?`, req.BatchID).Scan(&totalSuccess, &totalFail)

	_, _ = tx.Exec(`
		UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?
	`, int(totalSuccess.Int64)+successCount, int(totalFail.Int64)-successCount, req.BatchID)

	_ = createBatchAuditNote(tx, req.BatchID, fmt.Sprintf("重试完成：成功%d条，失败%d条", successCount, failCount), user)

	if err = tx.Commit(); err != nil {
		return nil, err
	}

	result.Success = successCount
	result.Fail = failCount

	return result, nil
}
