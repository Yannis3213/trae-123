package handlers

import (
	"backend/database"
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
		orderNo        string
		deliveryDate   string
		routeName      string
		driverName     string
		vehicleNo      string
		departureTemp  float64
		arrivalTemp    float64
		temperatureOK  int
		stationName    string
		stationLeader  string
		signStatus     string
		exceptionType  string
		exceptionRemark string
		status         string
		currentHandler string
		currentRole    string
		version        int
	}{
		{"CC20240101001", "2024-01-01", "路线A", "赵师傅", "京A12345", 2.0, 3.5, 1, "朝阳站", "刘团长", "正常签收", "无", "", "已归档", "王经理", "城市经理", 3},
		{"CC20240101002", "2024-01-01", "路线B", "钱师傅", "京B23456", 2.5, 5.0, 1, "海淀站", "陈团长", "缺材料签收", "缺材料", "缺少温度记录单", "待复核", "李履约", "履约专员", 2},
		{"CC20240101003", "2024-01-02", "路线C", "孙师傅", "京C34567", 2.0, 12.5, 0, "丰台站", "周团长", "异常签收", "超时", "到达温度超标", "草稿", "李履约", "履约专员", 1},
		{"CC20240101004", "2024-01-02", "路线A", "赵师傅", "京A12345", 2.0, 4.0, 1, "通州站", "吴团长", "异常签收", "退回补正", "被退回补正", "草稿", "李履约", "履约专员", 3},
		{"CC20240101005", "2024-01-03", "路线D", "李师傅", "京D45678", 2.0, 6.0, 1, "大兴站", "郑团长", "异常签收", "状态冲突", "系统状态不一致", "待复核", "李履约", "履约专员", 2},
		{"CC20240101006", "2024-01-03", "路线B", "钱师傅", "京B23456", 2.5, 3.0, 1, "顺义站", "孙团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1},
		{"CC20240101007", "2024-01-04", "路线C", "孙师傅", "京C34567", 2.0, 4.5, 1, "昌平站", "李团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1},
		{"CC20240101008", "2024-01-04", "路线A", "赵师傅", "京A12345", 2.0, 3.0, 1, "房山站", "赵团长", "正常签收", "无", "", "草稿", "李履约", "履约专员", 1},
	}

	for _, o := range orders {
		_, err := database.DB.Exec(
			"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			o.orderNo, o.deliveryDate, o.routeName, o.driverName, o.vehicleNo, o.departureTemp, o.arrivalTemp, o.temperatureOK, o.stationName, o.stationLeader, o.signStatus, o.exceptionType, o.exceptionRemark, o.status, o.currentHandler, o.currentRole, o.version,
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
	}{
		{"CC20240101001", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101001", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核"},
		{"CC20240101001", "状态变更", "待复核", "已归档", "王经理", "城市经理", "审核通过"},

		{"CC20240101002", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101002", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核"},

		{"CC20240101003", "创建", "", "草稿", "李履约", "履约专员", ""},

		{"CC20240101004", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101004", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核"},
		{"CC20240101004", "退回补正", "待复核", "草稿", "王经理", "城市经理", "材料不完整，需要补正"},

		{"CC20240101005", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101005", "状态变更", "草稿", "待复核", "李履约", "履约专员", "提交复核"},

		{"CC20240101006", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101007", "创建", "", "草稿", "李履约", "履约专员", ""},
		{"CC20240101008", "创建", "", "草稿", "李履约", "履约专员", ""},
	}

	for _, a := range auditLogs {
		_, err := database.DB.Exec(
			"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
			a.orderNo, a.action, a.fromStatus, a.toStatus, a.operator, a.operatorRole, a.reason,
		)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": fmt.Sprintf("创建审计日志失败: %v", err)})
		}
	}

	return c.JSON(fiber.Map{
		"message":     "种子数据创建成功",
		"userCount":   len(users),
		"orderCount":  len(orders),
		"auditCount":  len(auditLogs),
	})
}
