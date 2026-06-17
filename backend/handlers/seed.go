package handlers

import (
	"backend/database"
	"database/sql"
	"encoding/json"
	"fmt"

	"github.com/gofiber/fiber/v2"
)

func SeedData(c *fiber.Ctx) error {
	database.DB.Exec("DELETE FROM audit_logs")
	database.DB.Exec("DELETE FROM retry_records")
	database.DB.Exec("DELETE FROM import_details")
	database.DB.Exec("DELETE FROM batch_imports")
	database.DB.Exec("DELETE FROM cold_chain_orders")
	database.DB.Exec("DELETE FROM users")

	users := []struct {
		username    string
		displayName string
		password    string
		role        string
	}{
		{"lvyue01", "李履约", "demo123", "履约专员"},
		{"citymgr01", "王经理", "demo123", "城市经理"},
		{"leader01", "张团长", "demo123", "团长运营"},
	}

	for _, u := range users {
		_, err := database.DB.Exec(
			"INSERT INTO users (username, display_name, password, role) VALUES (?, ?, ?, ?)",
			u.username, u.displayName, u.password, u.role,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建用户失败: %v", err)})
		}
	}

	orders := []struct {
		orderNo         string
		deliveryDate    string
		routeName       string
		driverName      string
		vehicleNo       string
		departureTemp   float64
		arrivalTemp     float64
		temperatureOK   int
		stationName     string
		stationLeader   string
		signStatus      string
		exceptionType   string
		exceptionRemark string
		status          string
		currentHandler  string
		currentRole     string
		version         int
		auditRemark     string
	}{
		{"CC20240101001", "2024-01-01", "路线A", "赵师傅", "京A12345", 2.0, 3.5, 1, "朝阳站", "刘团长", "正常签收", "无", "", "已归档", "王经理", "城市经理", 3, "批量导入创建，经复核通过归档"},
		{"CC20240101002", "2024-01-01", "路线B", "钱师傅", "京B23456", 2.5, 5.0, 1, "海淀站", "陈团长", "缺材料签收", "缺材料", "缺少温度记录单", "待复核", "李履约", "履约专员", 2, "批量导入创建，提交复核中"},
		{"CC20240101003", "2024-01-02", "路线C", "孙师傅", "京C34567", 2.0, 12.5, 0, "丰台站", "周团长", "异常签收", "超时", "到达温度超标", "草稿", "李履约", "履约专员", 2, "批量导入覆盖，原版本v1，新版本v2"},
		{"CC20240101004", "2024-01-02", "路线A", "赵师傅", "京A12345", 2.0, 4.0, 1, "通州站", "吴团长", "异常签收", "退回补正", "被退回补正后经重试覆盖", "草稿", "李履约", "履约专员", 3, "城市经理退回补正后重试覆盖，状态回到草稿"},
		{"CC20240101005", "2024-01-03", "路线D", "李师傅", "京D45678", 2.0, 6.0, 1, "大兴站", "郑团长", "异常签收", "状态冲突", "系统状态不一致", "待复核", "李履约", "履约专员", 2, "批量导入创建，提交复核中"},
		{"CC20240101006", "2024-01-03", "路线B", "钱师傅", "京B23456", 2.5, 3.0, 1, "顺义站", "孙团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增"},
		{"CC20240101007", "2024-01-04", "路线C", "孙师傅", "京C34567", 2.0, 4.5, 1, "昌平站", "李团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增"},
		{"CC20240101008", "2024-01-04", "路线A", "赵师傅", "京A12345", 2.0, 3.0, 1, "房山站", "赵团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增"},
		{"CC20240101009", "2024-01-05", "路线D", "周师傅", "京E56789", 2.2, 3.8, 1, "东城站", "马团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增"},
		{"CC20240101010", "2024-01-05", "路线E", "吴师傅", "京F67890", 3.0, 8.5, 0, "西城站", "朱团长", "异常签收", "超时", "配送超时2小时，经退回补正后重试覆盖", "草稿", "李履约", "履约专员", 2, "城市经理退回补正后，履约专员重试覆盖成功"},
	}

	for _, o := range orders {
		_, err := database.DB.Exec(
			"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			o.orderNo, o.deliveryDate, o.routeName, o.driverName, o.vehicleNo, o.departureTemp, o.arrivalTemp, o.temperatureOK, o.stationName, o.stationLeader, o.signStatus, o.exceptionType, o.exceptionRemark, o.status, o.currentHandler, o.currentRole, o.version, o.auditRemark,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建订单失败: %v", err)})
		}
	}

	auditAuditID := make(map[string]int64)

	insertAudit := func(orderNo, action, fromStatus, toStatus, operator, operatorRole, reason, failReason, detail, createdAt string, retryRecordID int64) int64 {
		var err error
		var res sql.Result
		if failReason != "" {
			res, err = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, retry_record_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
				orderNo, action, fromStatus, toStatus, operator, operatorRole, reason, failReason, detail, retryRecordID, createdAt,
			)
		} else {
			res, err = database.DB.Exec(
				"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, retry_record_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)",
				orderNo, action, fromStatus, toStatus, operator, operatorRole, reason, detail, retryRecordID, createdAt,
			)
		}
		if err != nil {
			return 0
		}
		id, _ := res.LastInsertId()
		return id
	}

	insertRetry := func(importDetailID, batchID int64, orderNo, result, errMsg, importType, fromStatus, toStatus, operator, operatorRole, originalData, createdAt string, auditLogID int64) int64 {
		res, err := database.DB.Exec(
			"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, audit_log_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			importDetailID, batchID, orderNo, result, errMsg, importType, fromStatus, toStatus, operator, operatorRole, originalData, auditLogID, createdAt,
		)
		if err != nil {
			return 0
		}
		id, _ := res.LastInsertId()
		return id
	}

	insertAuditIndependent := func(orderNo, action, fromStatus, toStatus, operator, operatorRole, reason, failReason, detail, createdAt string) {
		insertAudit(orderNo, action, fromStatus, toStatus, operator, operatorRole, reason, failReason, detail, createdAt, 0)
	}

	insertAuditIndependent("CC20240101001", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", "", "2024-01-01 15:00:00")
	insertAuditIndependent("CC20240101001", "状态变更", "待复核", "已归档", "王经理", "城市经理", "审核通过", "", "", "2024-01-01 17:30:00")

	insertAuditIndependent("CC20240101002", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", "", "2024-01-01 15:10:00")

	insertAuditIndependent("CC20240101004", "创建", "", "草稿", "李履约", "履约专员", "", "", "", "2024-01-02 10:00:00")
	insertAuditIndependent("CC20240101004", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", "", "2024-01-02 11:00:00")
	insertAuditIndependent("CC20240101004", "退回补正", "待复核", "草稿", "王经理", "城市经理", "材料不完整，需要补正", "", "", "2024-01-02 16:00:00")

	insertAuditIndependent("CC20240101005", "创建", "", "草稿", "李履约", "履约专员", "", "", "", "2024-01-03 09:00:00")
	insertAuditIndependent("CC20240101005", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", "", "2024-01-03 10:00:00")

	insertAuditIndependent("CC20240101010", "退回补正", "待复核", "草稿", "王经理", "城市经理", "温度数据异常，退回重录", "", "", "2024-01-05 14:50:00")

	_, err := database.DB.Exec(
		"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at) VALUES ('BATCH-2024010501', 4, 4, 0, 3, 1, 0, '已完成', '李履约', '2024-01-05 09:30:00')",
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建批次1失败: %v", err)})
	}
	batchID1 := int64(1)

	batch1Details := []struct {
		orderNo    string
		importType string
		status     string
		errMsg     string
		retryCount int
		origData   string
		createdAt  string
	}{
		{"CC20240101006", "新增", "成功", "", 0, `{"order_no":"CC20240101006","delivery_date":"2024-01-03","route_name":"路线B"}`, "2024-01-05 09:30:00"},
		{"CC20240101007", "新增", "成功", "", 0, `{"order_no":"CC20240101007","delivery_date":"2024-01-04","route_name":"路线C"}`, "2024-01-05 09:30:02"},
		{"CC20240101003", "覆盖", "成功", "", 0, `{"order_no":"CC20240101003","arrival_temp":12.5}`, "2024-01-05 09:30:04"},
		{"CC20240101008", "新增", "成功", "", 0, `{"order_no":"CC20240101008","delivery_date":"2024-01-04","route_name":"路线A"}`, "2024-01-05 09:30:06"},
	}

	for _, d := range batch1Details {
		detailRes, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			batchID1, d.orderNo, d.importType, d.status, d.errMsg, d.retryCount, d.origData, d.createdAt,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建导入明细失败: %v", err)})
		}
		detailID, _ := detailRes.LastInsertId()

		var fromStatus, toStatus, auditReason string
		if d.importType == "新增" {
			fromStatus = ""
			toStatus = "草稿"
			auditReason = "新增导入"
		} else {
			fromStatus = "草稿"
			toStatus = "草稿"
			auditReason = "覆盖导入"
		}

		auditID := insertAudit(d.orderNo, "批量导入", fromStatus, toStatus, "李履约", "履约专员", auditReason, "", d.origData, d.createdAt, 0)
		retryID := insertRetry(detailID, batchID1, d.orderNo, d.status, d.errMsg, d.importType, fromStatus, toStatus, "李履约", "履约专员", d.origData, d.createdAt, auditID)
		if auditID > 0 && retryID > 0 {
			database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID, auditID)
			database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID, retryID)
		}
	}

	_, err = database.DB.Exec(
		"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at) VALUES ('BATCH-2024010502', 3, 2, 1, 1, 1, 1, '已完成', '李履约', '2024-01-05 14:20:00')",
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建批次2失败: %v", err)})
	}
	batchID2 := int64(2)

	batch2Orig10, _ := json.Marshal(map[string]interface{}{
		"order_no":      "CC20240101010",
		"delivery_date": "2024-01-05",
		"route_name":    "路线E",
		"driver_name":   "吴师傅",
		"arrival_temp":  8.5,
	})

	batch2Details := []struct {
		orderNo    string
		importType string
		status     string
		errMsg     string
		retryCount int
		origData   string
		createdAt  string
	}{
		{"CC20240101009", "新增", "成功", "", 0, `{"order_no":"CC20240101009","delivery_date":"2024-01-05","route_name":"路线D"}`, "2024-01-05 14:20:00"},
		{"CC20240101010", "覆盖", "成功", "", 1, string(batch2Orig10), "2024-01-05 14:20:02"},
		{"CC20240101005", "冲突", "失败", "订单状态为待复核，无法覆盖", 0, `{"order_no":"CC20240101005"}`, "2024-01-05 14:20:04"},
	}

	var detailID10 int64
	for i, d := range batch2Details {
		detailRes, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			batchID2, d.orderNo, d.importType, d.status, d.errMsg, d.retryCount, d.origData, d.createdAt,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建导入明细失败: %v", err)})
		}
		detailID, _ := detailRes.LastInsertId()
		if i == 1 {
			detailID10 = detailID
		}

		if d.orderNo == "CC20240101010" {
			fromStatus := "待复核"
			toStatus := "待复核"
			auditID := insertAudit(d.orderNo, "批量导入", fromStatus, toStatus, "李履约", "履约专员", "导入冲突", "订单状态为待复核，无法覆盖", d.origData, d.createdAt, 0)
			retryID := insertRetry(detailID, batchID2, d.orderNo, "失败", "订单状态为待复核，无法覆盖", "冲突", fromStatus, toStatus, "李履约", "履约专员", d.origData, d.createdAt, auditID)
			if auditID > 0 && retryID > 0 {
				database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID, auditID)
				database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID, retryID)
			}
		} else if d.orderNo == "CC20240101005" {
			fromStatus := "待复核"
			toStatus := "待复核"
			auditID := insertAudit(d.orderNo, "批量导入", fromStatus, toStatus, "李履约", "履约专员", "导入冲突", d.errMsg, d.origData, d.createdAt, 0)
			retryID := insertRetry(detailID, batchID2, d.orderNo, d.status, d.errMsg, d.importType, fromStatus, toStatus, "李履约", "履约专员", d.origData, d.createdAt, auditID)
			if auditID > 0 && retryID > 0 {
				database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID, auditID)
				database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID, retryID)
			}
		} else {
			fromStatus := ""
			toStatus := "草稿"
			auditID := insertAudit(d.orderNo, "批量导入", fromStatus, toStatus, "李履约", "履约专员", "新增导入", "", d.origData, d.createdAt, 0)
			retryID := insertRetry(detailID, batchID2, d.orderNo, d.status, d.errMsg, d.importType, fromStatus, toStatus, "李履约", "履约专员", d.origData, d.createdAt, auditID)
			if auditID > 0 && retryID > 0 {
				database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID, auditID)
				database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID, retryID)
			}
		}
	}

	{
		origData := string(batch2Orig10)
		auditID := insertAudit("CC20240101010", "重试", "草稿", "草稿", "李履约", "履约专员", "重试覆盖", "", origData, "2024-01-05 15:10:00", 0)
		retryID := insertRetry(detailID10, batchID2, "CC20240101010", "成功", "", "覆盖", "草稿", "草稿", "李履约", "履约专员", origData, "2024-01-05 15:10:00", auditID)
		if auditID > 0 && retryID > 0 {
			database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID, auditID)
			database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID, retryID)
		}
	}

	{
		batchID3 := int64(0)
		batch3Res, err := database.DB.Exec(
			"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at) VALUES ('BATCH-2024010401', 1, 0, 1, 0, 0, 1, '已完成', '李履约', '2024-01-04 16:30:00')",
		)
		if err == nil {
			batchID3, _ = batch3Res.LastInsertId()
		}
		origData := `{"order_no":"CC20240101004","delivery_date":"2024-01-02","route_name":"路线A","sign_status":"异常签收"}`
		if batchID3 > 0 {
			detailRes, err := database.DB.Exec(
				"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, retry_count, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
				batchID3, "CC20240101004", "冲突", "失败", "订单状态为待复核，无法覆盖", 1, origData, "2024-01-04 16:30:00",
			)
			if err == nil {
				detailID, _ := detailRes.LastInsertId()
				auditID1 := insertAudit("CC20240101004", "批量导入", "待复核", "待复核", "李履约", "履约专员", "导入冲突", "订单状态为待复核，无法覆盖", origData, "2024-01-04 16:30:00", 0)
				retryID1 := insertRetry(detailID, batchID3, "CC20240101004", "失败", "订单状态为待复核，无法覆盖", "冲突", "待复核", "待复核", "李履约", "履约专员", origData, "2024-01-04 16:30:00", auditID1)
				if auditID1 > 0 && retryID1 > 0 {
					database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID1, auditID1)
					database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID1, retryID1)
				}

				retryOrigData := `{"order_no":"CC20240101004","delivery_date":"2024-01-02","route_name":"路线A","exception_remark":"已补正完整材料"}`
				auditID2 := insertAudit("CC20240101004", "重试", "草稿", "草稿", "李履约", "履约专员", "重试覆盖", "", retryOrigData, "2024-01-04 17:30:00", 0)
				retryID2 := insertRetry(detailID, batchID3, "CC20240101004", "成功", "", "覆盖", "草稿", "草稿", "李履约", "履约专员", retryOrigData, "2024-01-04 17:30:00", auditID2)
				if auditID2 > 0 && retryID2 > 0 {
					database.DB.Exec("UPDATE audit_logs SET retry_record_id = ? WHERE id = ?", retryID2, auditID2)
					database.DB.Exec("UPDATE retry_records SET audit_log_id = ? WHERE id = ?", auditID2, retryID2)
				}
			}
		}
	}

	_ = auditAuditID

	return c.JSON(fiber.Map{
		"message":    "种子数据创建成功",
		"userCount":  len(users),
		"orderCount": len(orders),
		"batchCount": 3,
		"trace_note": "覆盖场景：新增、覆盖、冲突失败、退回补正后重试成功",
	})
}
