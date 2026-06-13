package services

import (
	"database/sql"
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
			_ = createAuditNote(tx, "", res.Message, user)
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
			_ = createAuditNote(tx, "", fmt.Sprintf("批次导入失败：台账号%s重复回填被拦截", item.LedgerNo), user)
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
			_ = createAuditNote(tx, "", fmt.Sprintf("批次导入失败：工单号%s线上线下冲突被拦截", item.OrderNo), user)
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
			INSERT INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, ledgerID, batchID, item.LedgerNo, item.SourceSystem, item.OriginalData, importDiff, woID)

		if err != nil {
			res.Success = false
			res.Message = "台账创建失败：" + err.Error()
			res.ExceptionCode = "LEDGER_CREATE_ERROR"
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

		_, err = tx.Exec(`
			INSERT INTO work_orders (
				id, order_no, status, version, is_overdue, is_timeout, due_date,
				customer_name, customer_phone, customer_address,
				report_source, report_content, leak_type, leak_location,
				report_by, report_verified, current_handler,
				batch_id, ledger_id
			) VALUES (?, ?, 'pending_review', 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002', ?, ?)
		`, woID, orderNo, item.DueDate,
			item.CustomerName, item.CustomerPhone, item.CustomerAddress,
			item.ReportSource, item.ReportContent, item.LeakType, item.LeakLocation,
			user.ID, batchID, ledgerID)

		if err != nil {
			res.Success = false
			res.Message = "工单创建失败：" + err.Error()
			res.ExceptionCode = "ORDER_CREATE_ERROR"
			result.Items = append(result.Items, res)
			failCount++
			continue
		}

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
		var id, ledgerNo, sourceSystem, importDiff, workOrderID, createdAt, orderNo, status, batchNo sql.NullString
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
