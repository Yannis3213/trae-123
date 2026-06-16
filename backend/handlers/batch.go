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

func BatchImport(c *fiber.Ctx) error {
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
		row := database.DB.QueryRow("SELECT status, version FROM cold_chain_orders WHERE order_no = ?", o.OrderNo)
		exists := row.Scan(&existingStatus, &existingVersion) == nil

		var importType string
		var detailStatus string
		var errorMessage string

		if !exists {
			importType = "新增"
			tempOK := 1
			if !o.TemperatureOK {
				tempOK = 0
			}
			status := o.Status
			if status == "" {
				status = "草稿"
			}
			signStatus := o.SignStatus
			if signStatus == "" {
				signStatus = "正常签收"
			}
			exceptionType := o.ExceptionType
			if exceptionType == "" {
				exceptionType = "无"
			}

			_, err := database.DB.Exec(
				"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
				o.OrderNo, o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, status, req.Operator, req.OperatorRole,
			)
			if err != nil {
				detailStatus = "失败"
				errorMessage = err.Error()
				failCount++
			} else {
				detailStatus = "成功"
				successCount++
				newCount++

				_, _ = database.DB.Exec(
					"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, '批量导入', '', ?, ?, ?, '新增导入', ?)",
					o.OrderNo, status, req.Operator, req.OperatorRole, string(originalData),
				)
			}
		} else if existingStatus == "草稿" {
			importType = "覆盖"
			newVersion := existingVersion + 1
			tempOK := 1
			if !o.TemperatureOK {
				tempOK = 0
			}

			_, err := database.DB.Exec(
				"UPDATE cold_chain_orders SET delivery_date=?, route_name=?, driver_name=?, vehicle_no=?, departure_temp=?, arrival_temp=?, temperature_ok=?, station_name=?, station_leader=?, sign_status=?, exception_type=?, exception_remark=?, status=?, current_handler=?, current_role=?, version=?, updated_at=CURRENT_TIMESTAMP WHERE order_no=?",
				o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, o.SignStatus, o.ExceptionType, o.ExceptionRemark, o.Status, req.Operator, req.OperatorRole, newVersion, o.OrderNo,
			)
			if err != nil {
				detailStatus = "失败"
				errorMessage = err.Error()
				failCount++
			} else {
				detailStatus = "成功"
				successCount++
				overrideCount++

				_, _ = database.DB.Exec(
					"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, detail) VALUES (?, '批量导入', ?, ?, ?, ?, '覆盖导入', ?)",
					o.OrderNo, existingStatus, o.Status, req.Operator, req.OperatorRole, string(originalData),
				)
			}
		} else {
			importType = "冲突"
			detailStatus = "失败"
			errorMessage = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
			failCount++
			conflictCount++
		}

		var detail models.ImportDetail
		detailRow := database.DB.QueryRow(
			"SELECT id, batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at FROM import_details WHERE batch_id = ? AND order_no = ? ORDER BY id DESC LIMIT 1",
			batchID, o.OrderNo,
		)

		_ = detailRow.Scan(&detail.ID, &detail.BatchID, &detail.OrderNo, &detail.ImportType, &detail.Status, &detail.ErrorMessage, &detail.RetryCount, &detail.OriginalData, &detail.CreatedAt)

		result, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, original_data) VALUES (?, ?, ?, ?, ?, ?)",
			batchID, o.OrderNo, importType, detailStatus, errorMessage, string(originalData),
		)
		if err == nil {
			detailID, _ := result.LastInsertId()
			detail.ID = int(detailID)
		}

		detail = models.ImportDetail{
			ID:           detail.ID,
			BatchID:      int(batchID),
			OrderNo:      o.OrderNo,
			ImportType:   importType,
			Status:       detailStatus,
			ErrorMessage: errorMessage,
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

	if detail.Status == "成功" {
		return c.Status(400).JSON(fiber.Map{"error": "该记录已成功，无需重试"})
	}

	var o models.ColdChainOrder
	err = json.Unmarshal([]byte(detail.OriginalData), &o)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "原始数据解析失败"})
	}

	var result string
	var errorMsg string

	var existingStatus string
	var existingVersion int
	existRow := database.DB.QueryRow("SELECT status, version FROM cold_chain_orders WHERE order_no = ?", o.OrderNo)
	exists := existRow.Scan(&existingStatus, &existingVersion) == nil

	if !exists {
		tempOK := 1
		if !o.TemperatureOK {
			tempOK = 0
		}
		status := o.Status
		if status == "" {
			status = "草稿"
		}
		signStatus := o.SignStatus
		if signStatus == "" {
			signStatus = "正常签收"
		}
		exceptionType := o.ExceptionType
		if exceptionType == "" {
			exceptionType = "无"
		}

		_, err := database.DB.Exec(
			"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
			o.OrderNo, o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, signStatus, exceptionType, o.ExceptionRemark, status, req.Operator, req.OperatorRole,
		)
		if err != nil {
			result = "失败"
			errorMsg = err.Error()
		} else {
			result = "成功"
			_, _ = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, '重试', '', ?, ?, ?, '重试新增')",
				o.OrderNo, status, req.Operator, req.OperatorRole,
			)
		}
	} else if existingStatus == "草稿" {
		newVersion := existingVersion + 1
		tempOK := 1
		if !o.TemperatureOK {
			tempOK = 0
		}

		_, err := database.DB.Exec(
			"UPDATE cold_chain_orders SET delivery_date=?, route_name=?, driver_name=?, vehicle_no=?, departure_temp=?, arrival_temp=?, temperature_ok=?, station_name=?, station_leader=?, sign_status=?, exception_type=?, exception_remark=?, status=?, current_handler=?, current_role=?, version=?, updated_at=CURRENT_TIMESTAMP WHERE order_no=?",
			o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, o.SignStatus, o.ExceptionType, o.ExceptionRemark, o.Status, req.Operator, req.OperatorRole, newVersion, o.OrderNo,
		)
		if err != nil {
			result = "失败"
			errorMsg = err.Error()
		} else {
			result = "成功"
			_, _ = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, '重试', ?, ?, ?, ?, '重试覆盖')",
				o.OrderNo, existingStatus, o.Status, req.Operator, req.OperatorRole,
			)
		}
	} else {
		result = "失败"
		errorMsg = fmt.Sprintf("订单状态为%s，无法覆盖", existingStatus)
	}

	_, err = database.DB.Exec(
		"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, operator) VALUES (?, ?, ?, ?, ?, ?)",
		detail.ID, detail.BatchID, detail.OrderNo, result, errorMsg, req.Operator,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	newRetryCount := detail.RetryCount + 1
	newStatus := "成功"
	if result == "失败" {
		newStatus = "失败"
	}

	_, err = database.DB.Exec(
		"UPDATE import_details SET status=?, error_message=?, retry_count=? WHERE id=?",
		newStatus, errorMsg, newRetryCount, detailID,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	if result == "成功" && detail.Status == "失败" {
		_, _ = database.DB.Exec(
			"UPDATE batch_imports SET success_count = success_count + 1, fail_count = CASE WHEN fail_count > 0 THEN fail_count - 1 ELSE 0 END WHERE id = ?",
			detail.BatchID,
		)
	}

	return c.JSON(fiber.Map{
		"result":      result,
		"errorMessage": errorMsg,
		"retryCount":  newRetryCount,
	})
}
