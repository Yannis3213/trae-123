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

		if !exists {
			importType = TypeNew
			fromStatus = ""
			toStatus = StatusDraft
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

				_, _ = database.DB.Exec(
					"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
					o.OrderNo, ActionBatch, fromStatus, toStatus, req.Operator, req.OperatorRole, "新增导入", string(originalData),
				)
			}
		} else if existingStatus == StatusDraft {
			importType = TypeOverride
			fromStatus = existingStatus
			toStatus = StatusDraft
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

				_, _ = database.DB.Exec(
					"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
					o.OrderNo, ActionBatch, fromStatus, toStatus, req.Operator, req.OperatorRole, "覆盖导入", string(originalData),
				)
			}
		} else {
			importType = TypeConflict
			detailStatus = ResultFail
			errorMessage = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
			fromStatus = existingStatus
			toStatus = existingStatus
			failCount++
			conflictCount++

			_, _ = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
				o.OrderNo, ActionBatch, fromStatus, toStatus, req.Operator, req.OperatorRole, "导入冲突", errorMessage, string(originalData),
			)
		}

		res, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, original_data) VALUES (?, ?, ?, ?, ?, ?)",
			batchID, o.OrderNo, importType, detailStatus, errorMessage, string(originalData),
		)
		var detailID int64
		if err == nil {
			detailID, _ = res.LastInsertId()
		}

		_, _ = database.DB.Exec(
			"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			detailID, batchID, o.OrderNo, detailStatus, errorMessage, importType, fromStatus, toStatus, req.Operator, req.OperatorRole, string(originalData),
		)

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
			_, _ = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
				o.OrderNo, ActionRetry, fromStatus, toStatus, req.Operator, req.OperatorRole, "重试新增", string(detail.OriginalData),
			)
		}
	} else if existingStatus == StatusDraft {
		importType = TypeOverride
		fromStatus = existingStatus
		toStatus = StatusDraft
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
			_, _ = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
				o.OrderNo, ActionRetry, fromStatus, toStatus, req.Operator, req.OperatorRole, "重试覆盖", string(detail.OriginalData),
			)
		}
	} else {
		result = ResultFail
		errorMsg = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
		importType = TypeConflict
		fromStatus = existingStatus
		toStatus = existingStatus

		_, _ = database.DB.Exec(
			"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			o.OrderNo, ActionRetry, fromStatus, toStatus, req.Operator, req.OperatorRole, "重试冲突", errorMsg, string(detail.OriginalData),
		)
	}

	newRetryCount := detail.RetryCount + 1
	newStatus := result

	_, err = database.DB.Exec(
		"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		detail.ID, detail.BatchID, detail.OrderNo, result, errorMsg, importType, fromStatus, toStatus, req.Operator, req.OperatorRole, detail.OriginalData,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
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
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at FROM retry_records WHERE batch_id = ? ORDER BY id DESC",
		batchID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var records []models.RetryRecord
	for rows.Next() {
		var r models.RetryRecord
		err := rows.Scan(&r.ID, &r.ImportDetailID, &r.BatchID, &r.OrderNo, &r.Result, &r.ErrorMessage, &r.ImportType, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.OriginalData, &r.CreatedAt)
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
		"SELECT id, import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at FROM retry_records WHERE order_no = ? ORDER BY id DESC",
		orderNo,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var records []models.RetryRecord
	for rows.Next() {
		var r models.RetryRecord
		err := rows.Scan(&r.ID, &r.ImportDetailID, &r.BatchID, &r.OrderNo, &r.Result, &r.ErrorMessage, &r.ImportType, &r.FromStatus, &r.ToStatus, &r.Operator, &r.OperatorRole, &r.OriginalData, &r.CreatedAt)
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
