package handlers

import (
	"backend/database"
	"backend/models"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
)

const (
	StatusDraft     = "草稿"
	StatusPending   = "待复核"
	StatusArchived  = "已归档"
	SignNormal      = "正常签收"
	SignException   = "异常签收"
	SignMissing     = "缺材料签收"
	ExcNone         = "无"
	TypeNew         = "新增"
	TypeOverride    = "覆盖"
	TypeConflict    = "冲突"
	ResultSuccess   = "成功"
	ResultFail      = "失败"
	ActionBatch     = "批量导入"
	ActionRetry     = "重试"
)

func BatchImport(c *fiber.Ctx) error {
	user := c.Locals("user").(models.User)

	if user.Role != "履约专员" {
		return c.Status(403).JSON(fiber.Map{"error": "只有履约专员可以执行批量导入"})
	}

	var req models.BatchImportRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if len(req.Orders) == 0 {
		return c.Status(400).JSON(fiber.Map{"error": "导入数据不能为空"})
	}

	batchNo := "BATCH-" + time.Now().Format("20060102150405")

	result, err := database.DB.Exec(
		"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator) VALUES (?, ?, 0, 0, 0, 0, 0, '处理中', ?)",
		batchNo, len(req.Orders), req.Operator,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	batchID, _ := result.LastInsertId()

	var details []models.ImportDetail
	var successCount, failCount, newCount, overrideCount, conflictCount int

	for _, o := range req.Orders {
		originalData, _ := json.Marshal(o)

		var existingStatus string
		var existingVersion int
		var existingAuditRemark string
		row := database.DB.QueryRow("SELECT status, version, audit_remark FROM cold_chain_orders WHERE order_no = ?", o.OrderNo)
		exists := row.Scan(&existingStatus, &existingVersion, &existingAuditRemark) == nil

		var importType string
		var detailStatus string
		var errorMessage string
		var fromStatus, toStatus string
		var auditReason string

		if !exists {
			importType = TypeNew
			fromStatus = ""
			toStatus = StatusDraft
			auditReason = "新增导入"
			tempOK := 1
			if !o.TemperatureOK {
				tempOK = 0
			}
			signStatus := o.SignStatus
			if signStatus == "" {
				signStatus = SignNormal
			}
			exceptionType := o.ExceptionType
			if exceptionType == "" {
				exceptionType = ExcNone
			}
			auditRemark := fmt.Sprintf("批量导入新增，操作人：%s，批次：%s", req.Operator, batchNo)

			_, err := database.DB.Exec(
				"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
				o.OrderNo, o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, StatusDraft, req.Operator, req.OperatorRole, auditRemark,
			)
			if err != nil {
				detailStatus = ResultFail
				errorMessage = err.Error()
				failCount++
			} else {
				detailStatus = ResultSuccess
				successCount++
				newCount++
			}
		} else if existingStatus == StatusDraft {
			importType = TypeOverride
			fromStatus = existingStatus
			toStatus = StatusDraft
			auditReason = "覆盖导入"
			newVersion := existingVersion + 1
			tempOK := 1
			if !o.TemperatureOK {
				tempOK = 0
			}
			signStatus := o.SignStatus
			if signStatus == "" {
				signStatus = SignNormal
			}
			exceptionType := o.ExceptionType
			if exceptionType == "" {
				exceptionType = ExcNone
			}
			auditRemark := fmt.Sprintf("批量导入覆盖，原版本v%d，新版本v%d，操作人：%s，批次：%s", existingVersion, newVersion, req.Operator, batchNo)

			_, err := database.DB.Exec(
				"UPDATE cold_chain_orders SET delivery_date=?, route_name=?, driver_name=?, vehicle_no=?, departure_temp=?, arrival_temp=?, temperature_ok=?, station_name=?, station_leader=?, sign_status=?, exception_type=?, exception_remark=?, status=?, current_handler=?, current_role=?, version=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE order_no=?",
				o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, StatusDraft, req.Operator, req.OperatorRole, newVersion, auditRemark, o.OrderNo,
			)
			if err != nil {
				detailStatus = ResultFail
				errorMessage = err.Error()
				failCount++
			} else {
				detailStatus = ResultSuccess
				successCount++
				overrideCount++
			}
		} else {
			importType = TypeConflict
			detailStatus = ResultFail
			errorMessage = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
			fromStatus = existingStatus
			toStatus = existingStatus
			auditReason = "导入冲突"
			failCount++
			conflictCount++
		}

		var auditLogID int64
		if importType == TypeConflict {
			auditRes, _ := database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
				o.OrderNo, ActionBatch, fromStatus, toStatus, req.Operator, req.OperatorRole, auditReason, errorMessage, string(originalData),
			)
			auditLogID, _ = auditRes.LastInsertId()
		} else {
			auditRes, _ := database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
				o.OrderNo, ActionBatch, fromStatus, toStatus, req.Operator, req.OperatorRole, auditReason, string(originalData),
			)
			auditLogID, _ = auditRes.LastInsertId()
		}

		res, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, original_data) VALUES (?, ?, ?, ?, ?, ?)",
			batchID, o.OrderNo, importType, detailStatus, errorMessage, string(originalData),
		)
		var detailID int64
		if err == nil {
			detailID, _ = res.LastInsertId()
		}

		retryRes, _ := database.DB.Exec(
			"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			detailID, batchID, o.OrderNo, detailStatus, errorMessage, importType, fromStatus, toStatus, req.Operator, req.OperatorRole, string(originalData), auditLogID,
		)
		retryRecordID, _ := retryRes.LastInsertId()

		if auditLogID > 0 && retryRecordID > 0 {
			_, _ = database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryRecordID, auditLogID)
		}

		detail := models.ImportDetail{
			ID:           int(detailID),
			BatchID:      int(batchID),
			OrderNo:      o.OrderNo,
			ImportType:   importType,
			Status:       detailStatus,
			ErrorMessage: errorMessage,
			RetryCount:   0,
			OriginalData: string(originalData),
		}

		details = append(details, detail)
	}

	_, err = database.DB.Exec(
		"UPDATE batch_imports SET success_count=?, fail_count=?, new_count=?, override_count=?, conflict_count=?, status='已完成' WHERE id=?",
		successCount, failCount, newCount, overrideCount, conflictCount, batchID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	var batch models.BatchImport
	batchRow := database.DB.QueryRow(
		"SELECT id, batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at FROM batch_imports WHERE id = ?",
		batchID,
	)
	_ = batchRow.Scan(&batch.ID, &batch.BatchNo, &batch.TotalCount, &batch.SuccessCount, &batch.FailCount, &batch.NewCount, &batch.OverrideCount, &batch.ConflictCount, &batch.Status, &batch.Operator, &batch.CreatedAt)

	return c.JSON(models.BatchImportResponse{
		Batch:   batch,
		Details: details,
	})
}

func ListBatches(c *fiber.Ctx) error {
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 10
	}

	var total int
	err := database.DB.QueryRow("SELECT COUNT(*) FROM batch_imports").Scan(&total)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	offset := (page - 1) * pageSize
	rows, err := database.DB.Query(
		"SELECT id, batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at FROM batch_imports ORDER BY id DESC LIMIT ? OFFSET ?",
		pageSize, offset,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var batches []models.BatchImport
	for rows.Next() {
		var b models.BatchImport
		err := rows.Scan(&b.ID, &b.BatchNo, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.NewCount, &b.OverrideCount, &b.ConflictCount, &b.Status, &b.Operator, &b.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		batches = append(batches, b)
	}

	if batches == nil {
		batches = []models.BatchImport{}
	}

	return c.JSON(models.PaginatedResult{
		List:     batches,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}

func GetBatch(c *fiber.Ctx) error {
	batchID := c.Params("batchId")

	var batch models.BatchImport
	row := database.DB.QueryRow(
		"SELECT id, batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at FROM batch_imports WHERE id = ?",
		batchID,
	)
	err := row.Scan(&batch.ID, &batch.BatchNo, &batch.TotalCount, &batch.SuccessCount, &batch.FailCount, &batch.NewCount, &batch.OverrideCount, &batch.ConflictCount, &batch.Status, &batch.Operator, &batch.CreatedAt)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "批次不存在"})
	}

	rows, err := database.DB.Query(
		"SELECT id, batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at FROM import_details WHERE batch_id = ? ORDER BY id",
		batchID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var details []models.ImportDetail
	for rows.Next() {
		var d models.ImportDetail
		err := rows.Scan(&d.ID, &d.BatchID, &d.OrderNo, &d.ImportType, &d.Status, &d.ErrorMessage, &d.RetryCount, &d.OriginalData, &d.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		details = append(details, d)
	}

	if details == nil {
		details = []models.ImportDetail{}
	}

	return c.JSON(fiber.Map{
		"batch":   batch,
		"details": details,
	})
}

func RetryImport(c *fiber.Ctx) error {
	user := c.Locals("user").(models.User)

	if user.Role != "履约专员" {
		return c.Status(403).JSON(fiber.Map{"error": "只有履约专员可以执行重试"})
	}

	detailID := c.Params("detailId")
	var req models.RetryRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var detail models.ImportDetail
	row := database.DB.QueryRow(
		"SELECT id, batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at FROM import_details WHERE id = ?",
		detailID,
	)
	err := row.Scan(&detail.ID, &detail.BatchID, &detail.OrderNo, &detail.ImportType, &detail.Status, &detail.ErrorMessage, &detail.RetryCount, &detail.OriginalData, &detail.CreatedAt)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "导入详情不存在"})
	}

	if detail.Status == ResultSuccess {
		return c.Status(400).JSON(fiber.Map{"error": "该记录已成功，无需重试"})
	}

	var o models.ColdChainOrder
	err = json.Unmarshal([]byte(detail.OriginalData), &o)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "原始数据解析失败"})
	}

	var result string
	var errorMsg string
	var importType string
	var fromStatus, toStatus string
	var auditReason string

	var existingStatus string
	var existingVersion int
	var existingAuditRemark string
	existRow := database.DB.QueryRow("SELECT status, version, audit_remark FROM cold_chain_orders WHERE order_no = ?", o.OrderNo)
	exists := existRow.Scan(&existingStatus, &existingVersion, &existingAuditRemark) == nil

	originalImportType := detail.ImportType

	if !exists {
		importType = TypeNew
		fromStatus = ""
		toStatus = StatusDraft
		auditReason = "重试新增"
		tempOK := 1
		if !o.TemperatureOK {
			tempOK = 0
		}
		signStatus := o.SignStatus
		if signStatus == "" {
			signStatus = SignNormal
		}
		exceptionType := o.ExceptionType
		if exceptionType == "" {
			exceptionType = ExcNone
		}
		auditRemark := fmt.Sprintf("重试导入新增，操作人：%s", req.Operator)

		_, err := database.DB.Exec(
			"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
			o.OrderNo, o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, StatusDraft, req.Operator, req.OperatorRole, auditRemark,
		)
		if err != nil {
			result = ResultFail
			errorMsg = err.Error()
		} else {
			result = ResultSuccess
		}
	} else if existingStatus == StatusDraft {
		importType = TypeOverride
		fromStatus = existingStatus
		toStatus = StatusDraft
		auditReason = "重试覆盖"
		newVersion := existingVersion + 1
		tempOK := 1
		if !o.TemperatureOK {
			tempOK = 0
		}
		signStatus := o.SignStatus
		if signStatus == "" {
			signStatus = SignNormal
		}
		exceptionType := o.ExceptionType
		if exceptionType == "" {
			exceptionType = ExcNone
		}
		auditRemark := fmt.Sprintf("重试导入覆盖，原版本v%d，新版本v%d，操作人：%s", existingVersion, newVersion, req.Operator)

		_, err := database.DB.Exec(
			"UPDATE cold_chain_orders SET delivery_date=?, route_name=?, driver_name=?, vehicle_no=?, departure_temp=?, arrival_temp=?, temperature_ok=?, station_name=?, station_leader=?, sign_status=?, exception_type=?, exception_remark=?, status=?, current_handler=?, current_role=?, version=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE order_no=?",
			o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, StatusDraft, req.Operator, req.OperatorRole, newVersion, auditRemark, o.OrderNo,
		)
		if err != nil {
			result = ResultFail
			errorMsg = err.Error()
		} else {
			result = ResultSuccess
		}
	} else {
		result = ResultFail
		errorMsg = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
		importType = TypeConflict
		fromStatus = existingStatus
		toStatus = existingStatus
		auditReason = "重试冲突"
	}

	var auditLogID int64
	if importType == TypeConflict {
		auditRes, _ := database.DB.Exec(
			"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			o.OrderNo, ActionRetry, fromStatus, toStatus, req.Operator, req.OperatorRole, auditReason, errorMsg, string(detail.OriginalData),
		)
		auditLogID, _ = auditRes.LastInsertId()
	} else {
		auditRes, _ := database.DB.Exec(
			"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			o.OrderNo, ActionRetry, fromStatus, toStatus, req.Operator, req.OperatorRole, auditReason, string(detail.OriginalData),
		)
		auditLogID, _ = auditRes.LastInsertId()
	}

	newRetryCount := detail.RetryCount + 1
	newStatus := result

	retryRes, err := database.DB.Exec(
		"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		detail.ID, detail.BatchID, detail.OrderNo, result, errorMsg, importType, fromStatus, toStatus, req.Operator, req.OperatorRole, detail.OriginalData, auditLogID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	retryRecordID, _ := retryRes.LastInsertId()

	if auditLogID > 0 && retryRecordID > 0 {
		_, _ = database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryRecordID, auditLogID)
	}

	_, err = database.DB.Exec(
		"UPDATE import_details SET import_type=?, status=?, error_message=?, retry_count=? WHERE id=?",
		importType, newStatus, errorMsg, newRetryCount, detailID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	wasConflict := originalImportType == TypeConflict
	isNowSuccess := result == ResultSuccess
	isNowConflict := importType == TypeConflict && result == ResultFail

	if wasConflict && isNowSuccess {
		database.DB.Exec("UPDATE batch_imports SET conflict_count = conflict_count - 1, fail_count = fail_count - 1, success_count = success_count + 1 WHERE id = ?", detail.BatchID)
		if importType == TypeNew {
			database.DB.Exec("UPDATE batch_imports SET new_count = new_count + 1 WHERE id = ?", detail.BatchID)
		} else if importType == TypeOverride {
			database.DB.Exec("UPDATE batch_imports SET override_count = override_count + 1 WHERE id = ?", detail.BatchID)
		}
	} else if wasConflict && isNowConflict {
	} else if !wasConflict && isNowSuccess {
		database.DB.Exec("UPDATE batch_imports SET fail_count = fail_count - 1, success_count = success_count + 1 WHERE id = ?", detail.BatchID)
		if detail.Status == ResultFail && originalImportType == TypeNew {
		} else if detail.Status == ResultFail && originalImportType == TypeOverride {
		}
	} else if !wasConflict && result == ResultFail {
	}

	var updatedDetail models.ImportDetail
	detailRow := database.DB.QueryRow(
		"SELECT id, batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at FROM import_details WHERE id = ?",
		detailID,
	)
	_ = detailRow.Scan(&updatedDetail.ID, &updatedDetail.BatchID, &updatedDetail.OrderNo, &updatedDetail.ImportType, &updatedDetail.Status, &updatedDetail.ErrorMessage, &updatedDetail.RetryCount, &updatedDetail.OriginalData, &updatedDetail.CreatedAt)

	var updatedBatch models.BatchImport
	batchRow := database.DB.QueryRow(
		"SELECT id, batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at FROM batch_imports WHERE id = ?",
		detail.BatchID,
	)
	_ = batchRow.Scan(&updatedBatch.ID, &updatedBatch.BatchNo, &updatedBatch.TotalCount, &updatedBatch.SuccessCount, &updatedBatch.FailCount, &updatedBatch.NewCount, &updatedBatch.OverrideCount, &updatedBatch.ConflictCount, &updatedBatch.Status, &updatedBatch.Operator, &updatedBatch.CreatedAt)

	var retryRecord models.RetryRecord
	retryRow := database.DB.QueryRow(
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at FROM retry_records WHERE import_detail_id = ? ORDER BY id DESC LIMIT 1",
		detail.ID,
	)
	_ = retryRow.Scan(&retryRecord.ID, &retryRecord.ImportDetailID, &retryRecord.BatchID, &retryRecord.OrderNo, &retryRecord.Result, &retryRecord.ErrorMessage, &retryRecord.ImportType, &retryRecord.FromStatus, &retryRecord.ToStatus, &retryRecord.Operator, &retryRecord.OperatorRole, &retryRecord.OriginalData, &retryRecord.CreatedAt)

	return c.JSON(models.RetryResponse{
		Result:      result,
		Detail:      updatedDetail,
		Batch:       updatedBatch,
		RetryRecord: retryRecord,
	})
}

func ListRetryRecordsByBatch(c *fiber.Ctx) error {
	batchID := c.Params("batchId")

	rows, err := database.DB.Query(
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id, created_at FROM retry_records WHERE batch_id = ? ORDER BY id DESC",
		batchID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var records []models.RetryRecord
	for rows.Next() {
		var r models.RetryRecord
		err := rows.Scan(&r.ID, &r.ImportDetailID, &r.BatchID, &r.OrderNo, &r.Result, &r.ErrorMessage, &r.ImportType, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.OriginalData, &r.AuditLogID, &r.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		records = append(records, r)
	}

	if records == nil {
		records = []models.RetryRecord{}
	}

	return c.JSON(fiber.Map{
		"list": records,
	})
}

func ListRetryRecordsByOrder(c *fiber.Ctx) error {
	orderNo := c.Params("orderNo")

	rows, err := database.DB.Query(
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id, created_at FROM retry_records WHERE order_no = ? ORDER BY id DESC",
		orderNo,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var records []models.RetryRecord
	for rows.Next() {
		var r models.RetryRecord
		err := rows.Scan(&r.ID, &r.ImportDetailID, &r.BatchID, &r.OrderNo, &r.Result, &r.ErrorMessage, &r.ImportType, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.OriginalData, &r.AuditLogID, &r.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		records = append(records, r)
	}

	if records == nil {
		records = []models.RetryRecord{}
	}

	return c.JSON(fiber.Map{
		"list": records,
	})
}

func GetTraceTimelineByOrder(c *fiber.Ctx) error {
	orderNo := c.Params("orderNo")

	retryRows, err := database.DB.Query(
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id, created_at FROM retry_records WHERE order_no = ? ORDER BY id ASC",
		orderNo,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer retryRows.Close()

	type rawRetry struct {
		r models.RetryRecord
	}
	var retries []rawRetry
	for retryRows.Next() {
		var r rawRetry
		_ = retryRows.Scan(&r.r.ID, &r.r.ImportDetailID, &r.r.BatchID, &r.r.OrderNo, &r.r.Result, &r.r.ErrorMessage, &r.r.ImportType, &r.r.FromStatus, &r.r.ToStatus, &r.r.Operator, &r.r.OperatorRole, &r.r.OriginalData, &r.r.AuditLogID, &r.r.CreatedAt)
		retries = append(retries, r)
	}

	auditRows, err := database.DB.Query(
		"SELECT id, order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, retry_record_id, created_at FROM audit_logs WHERE order_no = ? ORDER BY id ASC",
		orderNo,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer auditRows.Close()

	type rawAudit struct {
		a models.AuditLog
	}
	var audits []rawAudit
	for auditRows.Next() {
		var a rawAudit
		_ = auditRows.Scan(&a.a.ID, &a.a.OrderNo, &a.a.Action, &a.a.FromStatus, &a.a.ToStatus, &a.a.Operator, &a.a.OperatorRole, &a.a.Reason, &a.a.FailReason, &a.a.Detail, &a.a.RetryRecordID, &a.a.CreatedAt)
		audits = append(audits, a)
	}

	linkedAudit := make(map[int]models.AuditLog)
	linkedRetry := make(map[int]models.RetryRecord)
	for _, a := range audits {
		if a.a.RetryRecordID > 0 {
			linkedAudit[a.a.RetryRecordID] = a.a
		}
	}
	for _, r := range retries {
		if r.r.AuditLogID > 0 {
			linkedRetry[r.r.AuditLogID] = r.r
		}
	}

	var events []models.TraceEvent

	for _, r := range retries {
		var audit models.AuditLog
		if a, ok := linkedAudit[r.r.ID]; ok {
			audit = a
		}
		ev := models.TraceEvent{
			EventSource:    "import_retry",
			ID:             r.r.ID,
			OrderNo:        r.r.OrderNo,
			Action:         r.r.ImportType,
			ImportType:     r.r.ImportType,
			Result:         r.r.Result,
			FromStatus:     r.r.FromStatus,
			ToStatus:       r.r.ToStatus,
			Operator:       r.r.Operator,
			OperatorRole:   r.r.OperatorRole,
			ErrorMessage:   r.r.ErrorMessage,
			OriginalData:   r.r.OriginalData,
			BatchID:        r.r.BatchID,
			ImportDetailID: r.r.ImportDetailID,
			AuditLogID:     r.r.AuditLogID,
			CreatedAt:      r.r.CreatedAt,
		}
		if audit.ID > 0 {
			ev.Reason = audit.Reason
			ev.FailReason = audit.FailReason
			ev.Detail = audit.Detail
			ev.RetryRecordID = audit.RetryRecordID
		}
		events = append(events, ev)
	}

	usedAuditIDs := make(map[int]bool)
	for _, ev := range events {
		if ev.AuditLogID > 0 {
			usedAuditIDs[ev.AuditLogID] = true
		}
	}
	for _, a := range audits {
		if usedAuditIDs[a.a.ID] {
			continue
		}
		if a.a.RetryRecordID > 0 {
			continue
		}
		ev := models.TraceEvent{
			EventSource:  "audit",
			ID:           a.a.ID,
			OrderNo:      a.a.OrderNo,
			Action:       a.a.Action,
			FromStatus:   a.a.FromStatus,
			ToStatus:     a.a.ToStatus,
			Operator:     a.a.Operator,
			OperatorRole: a.a.OperatorRole,
			Reason:       a.a.Reason,
			FailReason:   a.a.FailReason,
			Detail:       a.a.Detail,
			RetryRecordID: a.a.RetryRecordID,
			CreatedAt:    a.a.CreatedAt,
		}
		events = append(events, ev)
	}

	for i := range events {
		for j := i + 1; j < len(events); j++ {
			if events[j].CreatedAt < events[i].CreatedAt {
				events[i], events[j] = events[j], events[i]
			}
		}
	}

	timeline := models.TraceTimeline{
		OrderNo: orderNo,
		Total:   len(events),
		Events:  events,
	}
	if timeline.Events == nil {
		timeline.Events = []models.TraceEvent{}
	}

	return c.JSON(timeline)
}

func GetTraceTimelineByBatch(c *fiber.Ctx) error {
	batchID := c.Params("batchId")

	var batchNo string
	batchRow := database.DB.QueryRow("SELECT batch_no FROM batch_imports WHERE id = ?", batchID)
	_ = batchRow.Scan(&batchNo)

	orderRows, err := database.DB.Query(
		"SELECT DISTINCT order_no FROM import_details WHERE batch_id = ? ORDER BY id ASC",
		batchID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer orderRows.Close()

	var orderNos []string
	for orderRows.Next() {
		var ono string
		_ = orderRows.Scan(&ono)
		orderNos = append(orderNos, ono)
	}

	type orderTimeline struct {
		OrderNo string              `json:"order_no"`
		Events  []models.TraceEvent `json:"events"`
		Total   int                 `json:"total"`
	}

	var batchTimeline struct {
		BatchID  int            `json:"batch_id"`
		BatchNo  string         `json:"batch_no"`
		Timeline []orderTimeline `json:"timeline"`
		Total    int            `json:"total_events"`
	}
	batchTimeline.BatchID, _ = strconv.Atoi(batchID)
	batchTimeline.BatchNo = batchNo
	batchTimeline.Timeline = []orderTimeline{}

	totalEvents := 0

	for _, orderNo := range orderNos {
		retryRows, err := database.DB.Query(
			"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id, created_at FROM retry_records WHERE batch_id = ? AND order_no = ? ORDER BY id ASC",
			batchID, orderNo,
		)
		if err != nil {
			continue
		}
		var retries []models.RetryRecord
		for retryRows.Next() {
			var r models.RetryRecord
			_ = retryRows.Scan(&r.ID, &r.ImportDetailID, &r.BatchID, &r.OrderNo, &r.Result, &r.ErrorMessage, &r.ImportType, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.OriginalData, &r.AuditLogID, &r.CreatedAt)
			retries = append(retries, r)
		}
		retryRows.Close()

		auditRows, err := database.DB.Query(
			"SELECT id, order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, retry_record_id, created_at FROM audit_logs WHERE order_no = ? ORDER BY id ASC",
			orderNo,
		)
		if err != nil {
			continue
		}
		var audits []models.AuditLog
		for auditRows.Next() {
			var a models.AuditLog
			_ = auditRows.Scan(&a.ID, &a.OrderNo, &a.Action, &a.FromStatus, &a.ToStatus, &a.Operator, &a.OperatorRole, &a.Reason, &a.FailReason, &a.Detail, &a.RetryRecordID, &a.CreatedAt)
			audits = append(audits, a)
		}
		auditRows.Close()

		var events []models.TraceEvent

		linkedAudit := make(map[int]models.AuditLog)
		for _, a := range audits {
			if a.RetryRecordID > 0 {
				linkedAudit[a.RetryRecordID] = a
			}
		}

		for _, r := range retries {
			audit := linkedAudit[r.ID]
			ev := models.TraceEvent{
				EventSource:    "import_retry",
				ID:             r.ID,
				OrderNo:        r.OrderNo,
				Action:         r.ImportType,
				ImportType:     r.ImportType,
				Result:         r.Result,
				FromStatus:     r.FromStatus,
				ToStatus:       r.ToStatus,
				Operator:       r.Operator,
				OperatorRole:   r.OperatorRole,
				ErrorMessage:   r.ErrorMessage,
				OriginalData:   r.OriginalData,
				BatchID:        r.BatchID,
				ImportDetailID: r.ImportDetailID,
				AuditLogID:     r.AuditLogID,
				RetryRecordID:  audit.RetryRecordID,
				CreatedAt:      r.CreatedAt,
			}
			if audit.ID > 0 {
				ev.Reason = audit.Reason
				ev.FailReason = audit.FailReason
				ev.Detail = audit.Detail
			}
			events = append(events, ev)
		}

		usedAuditIDs := make(map[int]bool)
		for _, ev := range events {
			if ev.AuditLogID > 0 {
				usedAuditIDs[ev.AuditLogID] = true
			}
		}
		for _, a := range audits {
			if usedAuditIDs[a.ID] {
				continue
			}
			if a.RetryRecordID > 0 {
				continue
			}
			events = append(events, models.TraceEvent{
				EventSource:   "audit",
				ID:            a.ID,
				OrderNo:       a.OrderNo,
				Action:        a.Action,
				FromStatus:    a.FromStatus,
				ToStatus:      a.ToStatus,
				Operator:      a.Operator,
				OperatorRole:  a.OperatorRole,
				Reason:        a.Reason,
				FailReason:    a.FailReason,
				Detail:        a.Detail,
				RetryRecordID: a.RetryRecordID,
				CreatedAt:     a.CreatedAt,
			})
		}

		for i := range events {
			for j := i + 1; j < len(events); j++ {
				if events[j].CreatedAt < events[i].CreatedAt {
					events[i], events[j] = events[j], events[i]
				}
			}
		}

		if events == nil {
			events = []models.TraceEvent{}
		}
		totalEvents += len(events)
		batchTimeline.Timeline = append(batchTimeline.Timeline, orderTimeline{
			OrderNo: orderNo,
			Events:  events,
			Total:   len(events),
		})
	}

	batchTimeline.Total = totalEvents

	return c.JSON(batchTimeline)
}
