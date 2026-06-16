package handlers

import (
	"backend/database"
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
		{"CC20240101003", "2024-01-02", "路线C", "孙师傅", "京C34567", 2.0, 12.5, 0, "丰台站", "周团长", "异常签收", "超时", "到达温度超标", "草稿", "李履约", "履约专员", 2, "批量导入覆盖，原版本v1，新版本v2，操作人：李履约，批次：BATCH-2024010501"},
		{"CC20240101004", "2024-01-02", "路线A", "赵师傅", "京A12345", 2.0, 4.0, 1, "通州站", "吴团长", "异常签收", "退回补正", "被退回补正", "草稿", "李履约", "履约专员", 3, "被城市经理退回补正，回到草稿"},
		{"CC20240101005", "2024-01-03", "路线D", "李师傅", "京D45678", 2.0, 6.0, 1, "大兴站", "郑团长", "异常签收", "状态冲突", "系统状态不一致", "待复核", "李履约", "履约专员", 2, "批量导入创建，提交复核中"},
		{"CC20240101006", "2024-01-03", "路线B", "钱师傅", "京B23456", 2.5, 3.0, 1, "顺义站", "孙团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增，操作人：李履约，批次：BATCH-2024010501"},
		{"CC20240101007", "2024-01-04", "路线C", "孙师傅", "京C34567", 2.0, 4.5, 1, "昌平站", "李团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增，操作人：李履约，批次：BATCH-2024010501"},
		{"CC20240101008", "2024-01-04", "路线A", "赵师傅", "京A12345", 2.0, 3.0, 1, "房山站", "赵团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增，操作人：李履约，批次：BATCH-2024010501"},
		{"CC20240101009", "2024-01-05", "路线D", "周师傅", "京E56789", 2.2, 3.8, 1, "东城站", "马团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1, "批量导入新增，操作人：李履约，批次：BATCH-2024010502"},
		{"CC20240101010", "2024-01-05", "路线E", "吴师傅", "京F67890", 3.0, 8.5, 0, "西城站", "朱团长", "异常签收", "超时", "配送超时2小时", "草稿", "李履约", "履约专员", 2, "重试导入覆盖，原版本v1，新版本v2，操作人：李履约"},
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

	auditLogs := []struct {
		orderNo      string
		action       string
		fromStatus   string
		toStatus     string
		operator     string
		operatorRole string
		reason       string
		failReason   string
		detail       string
	}{
		{"CC20240101001", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101001","delivery_date":"2024-01-01"}`},
		{"CC20240101001", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", ""},
		{"CC20240101001", "状态变更", "待复核", "已归档", "王经理", "城市经理", "审核通过", "", ""},

		{"CC20240101002", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101002","delivery_date":"2024-01-01"}`},
		{"CC20240101002", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", ""},

		{"CC20240101003", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101003","delivery_date":"2024-01-02"}`},
		{"CC20240101003", "批量导入", "草稿", "草稿", "李履约", "履约专员", "覆盖导入", "", `{"order_no":"CC20240101003","arrival_temp":12.5}`},

		{"CC20240101004", "创建", "", "草稿", "李履约", "履约专员", "", "", ""},
		{"CC20240101004", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", ""},
		{"CC20240101004", "退回补正", "待复核", "草稿", "王经理", "城市经理", "材料不完整，需要补正", "", ""},

		{"CC20240101005", "创建", "", "草稿", "李履约", "履约专员", "", "", ""},
		{"CC20240101005", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核", "", ""},

		{"CC20240101006", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101006"}`},
		{"CC20240101007", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101007"}`},
		{"CC20240101008", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101008"}`},

		{"CC20240101009", "批量导入", "", "草稿", "李履约", "履约专员", "新增导入", "", `{"order_no":"CC20240101009"}`},

		{"CC20240101010", "批量导入", "待复核", "待复核", "李履约", "履约专员", "导入冲突", "订单状态为待复核，无法覆盖", `{"order_no":"CC20240101010","arrival_temp":8.5}`},
		{"CC20240101010", "退回补正", "待复核", "草稿", "王经理", "城市经理", "温度数据异常，退回重录", "", ""},
		{"CC20240101010", "重试", "草稿", "草稿", "李履约", "履约专员", "重试覆盖", "", `{"order_no":"CC20240101010","arrival_temp":8.5}`},
	}

	for _, a := range auditLogs {
		_, err := database.DB.Exec(
			"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			a.orderNo, a.action, a.fromStatus, a.toStatus, a.operator, a.operatorRole, a.reason, a.failReason, a.detail,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建审计日志失败: %v", err)})
		}
	}

	_, err := database.DB.Exec(
		"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at) VALUES ('BATCH-2024010501', 4, 3, 1, 3, 1, 0, '已完成', '李履约', '2024-01-05 09:30:00')",
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建批次失败: %v", err)})
	}
	batchID1 := int64(1)

	batch1Details := []struct {
		orderNo    string
		importType string
		status     string
		errMsg     string
		retryCount int
		origData   string
	}{
		{"CC20240101006", "新增", "成功", "", 0, `{"order_no":"CC20240101006","delivery_date":"2024-01-03","route_name":"路线B"}`},
		{"CC20240101007", "新增", "成功", "", 0, `{"order_no":"CC20240101007","delivery_date":"2024-01-04","route_name":"路线C"}`},
		{"CC20240101003", "覆盖", "成功", "", 0, `{"order_no":"CC20240101003","arrival_temp":12.5}`},
		{"CC20240101008", "新增", "成功", "", 0, `{"order_no":"CC20240101008","delivery_date":"2024-01-04","route_name":"路线A"}`},
	}

	for i, d := range batch1Details {
		res, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, retry_count, original_data) VALUES (?, ?, ?, ?, ?, ?, ?)",
			batchID1, d.orderNo, d.importType, d.status, d.errMsg, d.retryCount, d.origData,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建导入明细失败: %v", err)})
		}
		detailID, _ := res.LastInsertId()
		var fromStatus, toStatus string
		if d.importType == "新增" {
			fromStatus = ""
			toStatus = "草稿"
		} else if d.importType == "覆盖" {
			fromStatus = "草稿"
			toStatus = "草稿"
		}
		_, _ = database.DB.Exec(
			"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			detailID, batchID1, d.orderNo, d.status, d.errMsg, d.importType, fromStatus, toStatus, "李履约", "履约专员", d.origData, "2024-01-05 09:30:00",
		)
		_ = i
	}

	_, err = database.DB.Exec(
		"INSERT INTO batch_imports (batch_no, total_count, success_count, fail_count, new_count, override_count, conflict_count, status, operator, created_at) VALUES ('BATCH-2024010502', 3, 2, 1, 1, 1, 1, '已完成', '李履约', '2024-01-05 14:20:00')",
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建批次失败: %v", err)})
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
	}{
		{"CC20240101009", "新增", "成功", "", 0, `{"order_no":"CC20240101009","delivery_date":"2024-01-05","route_name":"路线D"}`},
		{"CC20240101010", "覆盖", "成功", "", 1, string(batch2Orig10)},
		{"CC20240101005", "冲突", "失败", "订单状态为待复核，无法覆盖", 0, `{"order_no":"CC20240101005"}`},
	}

	var detailID10 int64
	for i, d := range batch2Details {
		res, err := database.DB.Exec(
			"INSERT INTO import_details (batch_id, order_no, import_type, status, error_message, retry_count, original_data) VALUES (?, ?, ?, ?, ?, ?, ?)",
			batchID2, d.orderNo, d.importType, d.status, d.errMsg, d.retryCount, d.origData,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建导入明细失败: %v", err)})
		}
		detailID, _ := res.LastInsertId()
		if i == 1 {
			detailID10 = detailID
		}

		var fromStatus, toStatus string
		if d.orderNo == "CC20240101010" {
			fromStatus = "待复核"
			toStatus = "待复核"
			_, _ = database.DB.Exec(
				"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
				detailID, batchID2, d.orderNo, "失败", "订单状态为待复核，无法覆盖", "冲突", fromStatus, toStatus, "李履约", "履约专员", d.origData, "2024-01-05 14:20:00",
			)
		} else {
			if d.importType == "新增" {
				fromStatus = ""
				toStatus = "草稿"
			} else if d.importType == "冲突" {
				fromStatus = "待复核"
				toStatus = "待复核"
			}
			_, _ = database.DB.Exec(
				"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
				detailID, batchID2, d.orderNo, d.status, d.errMsg, d.importType, fromStatus, toStatus, "李履约", "履约专员", d.origData, "2024-01-05 14:20:00",
			)
		}
	}

	_, err = database.DB.Exec(
		"INSERT INTO retry_records (import_detail_id, batch_id, order_no, result, error_message, import_type, from_status, to_status, operator, operator_role, original_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		detailID10, batchID2, "CC20240101010", "成功", "", "覆盖", "草稿", "草稿", "李履约", "履约专员", string(batch2Orig10), "2024-01-05 15:10:00",
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建重试记录失败: %v", err)})
	}

	return c.JSON(fiber.Map{
		"message":    "种子数据创建成功",
		"userCount":  len(users),
		"orderCount": len(orders),
		"auditCount": len(auditLogs),
		"batchCount": 2,
	})
}
