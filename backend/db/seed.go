package db

import (
	"database/sql"
	"log"
	"time"
)

func seedData() {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		log.Println("Count users error:", err)
		return
	}
	if count > 0 {
		return
	}

	tx, err := DB.Begin()
	if err != nil {
		log.Fatal(err)
	}
	defer tx.Rollback()

	users := []struct {
		id, username, password, name, role string
	}{
		{"u001", "registrar", "123456", "赵登记", "报修登记员"},
		{"u002", "auditor", "123456", "钱审核", "报修审核主管"},
		{"u003", "reviewer", "123456", "孙复核", "物业服务中心复核负责人"},
		{"u004", "steward", "123456", "周管家", "客服管家"},
		{"u005", "supervisor", "123456", "吴维修", "维修主管"},
		{"u006", "manager", "123456", "郑项目", "项目经理"},
	}

	for _, u := range users {
		_, err := tx.Exec("INSERT INTO users(id, username, password, name, role) VALUES(?,?,?,?,?)",
			u.id, u.username, u.password, u.name, u.role)
		if err != nil {
			log.Fatal("insert user:", err)
		}
	}

	now := time.Now()

	workOrders := []struct {
		id, orderNo, title, description, ownerName, ownerPhone, address, repairType,
		status, displayStatus, createdBy, createdByName, stage, assignedTo, assignedToName, exceptionReason string
		createdAt, updatedAt time.Time
		version              int
	}{
		{
			"wo001", "WO20260601001", "A区3栋201卫生间漏水", "业主反映卫生间主管道漏水，已渗水到楼下",
			"李业主", "13800000001", "A区3栋201", "水电维修",
			"待确认", "待确认", "u001", "赵登记", "业主报修",
			"", "", "",
			now.Add(-48 * time.Hour), now.Add(-48 * time.Hour), 1,
		},
		{
			"wo002", "WO20260601002", "B区5栋单元门门禁故障", "单元门门禁刷卡无反应，无法正常开关",
			"王业主", "13800000002", "B区5栋", "公共设施",
			"维修派单", "待确认", "u001", "赵登记", "维修派单",
			"u005", "吴维修", "",
			now.Add(-36 * time.Hour), now.Add(-24 * time.Hour), 2,
		},
		{
			"wo003", "WO20260601003", "C区1栋电梯异响", "1栋电梯运行时有异常摩擦声",
			"张业主", "13800000003", "C区1栋", "电梯维修",
			"异常", "异常", "u001", "赵登记", "维修派单",
			"u005", "吴维修", "配件暂缺，需协调供应商",
			now.Add(-60 * time.Hour), now.Add(-12 * time.Hour), 3,
		},
		{
			"wo004", "WO20260601004", "D区花园路灯不亮", "D区中央花园南侧三盏路灯不亮",
			"刘业主", "13800000004", "D区", "公共设施",
			"已归档", "已复查", "u001", "赵登记", "已归档",
			"u005", "吴维修", "",
			now.Add(-72 * time.Hour), now.Add(-1 * time.Hour), 5,
		},
		{
			"wo005", "WO20260601005", "E区2栋大堂空调故障", "E区2栋入户大堂中央空调制冷效果差，业主多次投诉",
			"陈业主", "13800000005", "E区2栋", "公共设施",
			"已归档", "已复查", "u001", "赵登记", "已归档",
			"u005", "吴维修", "",
			now.Add(-96 * time.Hour), now.Add(-30 * time.Minute), 7,
		},
	}

	for _, w := range workOrders {
		_, err := tx.Exec(`INSERT INTO work_orders(id, order_no, title, description, owner_name, owner_phone, address, repair_type,
			status, display_status, created_by, created_by_name, created_at, updated_at, version, stage, assigned_to, assigned_to_name, exception_reason)
			VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			w.id, w.orderNo, w.title, w.description, w.ownerName, w.ownerPhone, w.address, w.repairType,
			w.status, w.displayStatus, w.createdBy, w.createdByName, w.createdAt, w.updatedAt, w.version,
			w.stage, w.assignedTo, w.assignedToName, w.exceptionReason)
		if err != nil {
			log.Fatal("insert work order:", err)
		}
	}

	records := []struct {
		id, woID, source, stage, content, submittedBy, submittedByID, fieldName, oldVal, newVal string
		submittedAt                                                                            time.Time
	}{
		{"pr001", "wo001", "原始记录", "业主报修", "业主电话报修，卫生间主管道漏水已影响楼下101", "赵登记", "u001", "", "", "", now.Add(-48 * time.Hour)},
		{"pr002", "wo002", "原始记录", "业主报修", "业主现场登记，门禁刷卡无反应", "赵登记", "u001", "", "", "", now.Add(-36 * time.Hour)},
		{"pr003", "wo002", "补录记录", "维修派单", "补充门禁型号：海康威视DS-K1T105，已联系厂家技术支持", "周管家", "u004", "", "", "", now.Add(-28 * time.Hour)},
		{"pr004", "wo002", "补录记录", "维修派单", "业主联系方式补充：备用电话13900000002", "周管家", "u004", "owner_phone", "13800000002", "13800000002/13900000002", now.Add(-26 * time.Hour)},
		{"pr005", "wo003", "原始记录", "业主报修", "电梯运行有异响，轿厢晃动", "赵登记", "u001", "", "", "", now.Add(-60 * time.Hour)},
		{"pr006", "wo003", "补录记录", "维修派单", "电梯品牌补充：三菱，型号LEGY-III", "周管家", "u004", "", "", "", now.Add(-50 * time.Hour)},
		{"pr007", "wo003", "补录记录", "维修派单", "维修现场照片已上传，发现曳引机轴承磨损", "吴维修", "u005", "", "", "", now.Add(-20 * time.Hour)},
		{"pr008", "wo003", "原始记录", "异常记录", "供应商反馈轴承配件缺货，预计5天后到货", "吴维修", "u005", "", "", "", now.Add(-12 * time.Hour)},
		{"pr009", "wo004", "原始记录", "业主报修", "三盏路灯夜间不亮，影响业主通行", "赵登记", "u001", "", "", "", now.Add(-72 * time.Hour)},
		{"pr010", "wo004", "补录记录", "维修派单", "路灯型号：飞利浦BRP131 LED，功率30W", "周管家", "u004", "", "", "", now.Add(-68 * time.Hour)},
		{"pr011", "wo004", "补录记录", "维修派单", "补充物业现场联系人：李保安 13700000001", "周管家", "u004", "", "", "", now.Add(-65 * time.Hour)},
		{"pr012", "wo004", "原始记录", "维修派单", "更换LED驱动电源3只，测试恢复正常照明", "吴维修", "u005", "", "", "", now.Add(-24 * time.Hour)},
		{"pr013", "wo004", "原始记录", "完工回访", "电话回访刘业主，确认路灯已恢复照明，夜间照明正常，满意度良好", "郑项目", "u006", "", "", "", now.Add(-2 * time.Hour)},
		{"pr014", "wo004", "原始记录", "已归档", "物业服务中心复核，工单闭环，资料归档保存", "孙复核", "u003", "", "", "", now.Add(-1 * time.Hour)},

		{"pr015", "wo005", "原始记录", "业主报修", "E区2栋入户大堂中央空调制冷效果差，多位业主反馈室温偏高", "赵登记", "u001", "", "", "", now.Add(-96 * time.Hour)},
		{"pr016", "wo005", "补录记录", "业主报修", "空调品牌补充：格力GMV5多联机，2019年安装", "周管家", "u004", "", "", "", now.Add(-92 * time.Hour)},
		{"pr017", "wo005", "补录记录", "维修派单", "工程部初步检测：压缩机电流异常，怀疑制冷剂不足", "周管家", "u004", "", "", "", now.Add(-84 * time.Hour)},
		{"pr018", "wo005", "原始记录", "维修派单", "维修主管现场勘查，确认制冷剂泄漏，已补加R410A制冷剂5kg", "吴维修", "u005", "", "", "", now.Add(-72 * time.Hour)},
		{"pr019", "wo005", "补录记录", "维修派单", "维修现场照片已上传，空调出风口温度检测14°C，符合标准", "周管家", "u004", "", "", "", now.Add(-60 * time.Hour)},
		{"pr020", "wo005", "原始记录", "完工回访", "连续3天跟踪回访，大堂温度稳定在24-26°C，业主均表示满意", "郑项目", "u006", "", "", "", now.Add(-3 * time.Hour)},
		{"pr021", "wo005", "原始记录", "已归档", "物业服务中心复核：维修过程完整，回访记录齐全，同意归档", "孙复核", "u003", "", "", "", now.Add(-30 * time.Minute)},
	}

	for _, r := range records {
		_, err := tx.Exec(`INSERT INTO processing_records(id, work_order_id, source, stage, content, submitted_by, submitted_by_id,
			submitted_at, field_name, old_value, new_value) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
			r.id, r.woID, r.source, r.stage, r.content, r.submittedBy, r.submittedByID,
			r.submittedAt, r.fieldName, r.oldVal, r.newVal)
		if err != nil {
			log.Fatal("insert record:", err)
		}
	}

	auditLogs := []struct {
		id, woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason, excReason string
		createdAt                                                                                     time.Time
	}{
		{"al001", "wo001", "创建工单", "", "待确认", "u001", "赵登记", "报修登记员", "业主电话报修录入", "", "", now.Add(-48 * time.Hour)},
		{"al002", "wo002", "创建工单", "", "业主报修", "u001", "赵登记", "报修登记员", "业主现场登记", "", "", now.Add(-36 * time.Hour)},
		{"al003", "wo002", "补录补充", "", "", "u004", "周管家", "客服管家", "补充门禁型号信息", "", "", now.Add(-28 * time.Hour)},
		{"al004", "wo002", "补正编辑", "", "", "u004", "周管家", "客服管家", "补充业主备用联系方式", "", "", now.Add(-26 * time.Hour)},
		{"al005", "wo002", "越权操作", "", "", "u005", "吴维修", "维修主管", "尝试修改业主信息", "越权：维修主管无权编辑工单基础信息", "", now.Add(-25 * time.Hour)},
		{"al006", "wo002", "状态流转", "业主报修", "维修派单", "u002", "钱审核", "报修审核主管", "审核通过，派单至维修主管", "", "", now.Add(-24 * time.Hour)},
		{"al007", "wo003", "创建工单", "", "业主报修", "u001", "赵登记", "报修登记员", "业主电话报修电梯异响", "", "", now.Add(-60 * time.Hour)},
		{"al008", "wo003", "越权操作", "", "", "u003", "孙复核", "物业服务中心复核负责人", "尝试提前关闭工单", "越权：当前阶段不允许复核归档操作", "", now.Add(-55 * time.Hour)},
		{"al009", "wo003", "补录补充", "", "", "u004", "周管家", "客服管家", "补充电梯品牌型号", "", "", now.Add(-50 * time.Hour)},
		{"al010", "wo003", "状态流转", "业主报修", "维修派单", "u002", "钱审核", "报修审核主管", "派单至维修主管处理", "", "", now.Add(-30 * time.Hour)},
		{"al011", "wo003", "补录补充", "", "", "u005", "吴维修", "维修主管", "上传现场照片，确认轴承磨损", "", "", now.Add(-20 * time.Hour)},
		{"al012", "wo003", "异常标记", "维修派单", "异常", "u005", "吴维修", "维修主管",
			"【状态持久化】配件缺货异常：工单保留在维修派单阶段，display_status=异常，等待供应商到货后重新派单处理，当前无任何角色可执行流转",
			"", "配件暂缺，需协调供应商（曳引机轴承型号6312-2RS，预计5天后到货）", now.Add(-12 * time.Hour)},
		{"al012b", "wo003", "状态持久化-无可办动作", "异常", "异常", "u006", "郑项目", "项目经理",
			"【无可办动作样例】异常阶段无角色匹配可办动作：维修主管无法异常→完工回访；审核主管无法派单；复核负责人无法归档；管家/登记员无补正权限。工单仅在各角色的只读折叠区可见",
			"", "", now.Add(-11 * time.Hour)},
		{"al013", "wo004", "创建工单", "", "业主报修", "u001", "赵登记", "报修登记员", "业主群内反馈路灯故障", "", "", now.Add(-72 * time.Hour)},
		{"al014", "wo004", "补录补充", "", "", "u004", "周管家", "客服管家", "确认路灯型号及功率参数", "", "", now.Add(-68 * time.Hour)},
		{"al015", "wo004", "补录补充", "", "", "u004", "周管家", "客服管家", "补充物业现场联系人信息", "", "", now.Add(-65 * time.Hour)},
		{"al016", "wo004", "状态流转", "业主报修", "维修派单", "u002", "钱审核", "报修审核主管", "派单至维修组吴维修", "", "", now.Add(-48 * time.Hour)},
		{"al017", "wo004", "版本冲突", "维修派单", "维修派单", "u005", "吴维修", "维修主管", "重复提交维修完成", "版本冲突：数据已被其他操作更新，请刷新后重试", "", now.Add(-30 * time.Hour)},
		{"al018", "wo004", "状态流转", "维修派单", "完工回访", "u005", "吴维修", "维修主管", "路灯维修完成，待回访确认", "", "", now.Add(-24 * time.Hour)},
		{"al019", "wo004", "状态流转", "完工回访", "已复查", "u006", "郑项目", "项目经理", "业主确认修复，夜间照明正常，满意度良好", "", "", now.Add(-2 * time.Hour)},
		{"al020", "wo004", "状态流转", "已复查", "已归档", "u003", "孙复核", "物业服务中心复核负责人",
			"【状态持久化】已归档：工单进入最终态，stage=已归档，所有角色8项can_*动作全false，仅职责范围内可只读查看，禁止补正/流转/批量处理",
			"", "", now.Add(-1 * time.Hour)},

		{"al021", "wo005", "创建工单", "", "业主报修", "u001", "赵登记", "报修登记员", "业主电话报修E区2栋大堂空调制冷差", "", "", now.Add(-96 * time.Hour)},
		{"al022", "wo005", "补录补充", "", "", "u004", "周管家", "客服管家", "补充空调品牌型号：格力GMV5多联机", "", "", now.Add(-92 * time.Hour)},
		{"al023", "wo005", "越权操作", "", "", "u005", "吴维修", "维修主管", "尝试在派单前查看工单详情", "越权：当前角色无权查看或办理该工单", "", now.Add(-88 * time.Hour)},
		{"al024", "wo005", "状态流转", "业主报修", "维修派单", "u002", "钱审核", "报修审核主管", "审核通过，派单给维修主管吴维修", "", "", now.Add(-86 * time.Hour)},
		{"al025", "wo005", "补录补充", "", "", "u004", "周管家", "客服管家", "工程部初步检测记录录入", "", "", now.Add(-84 * time.Hour)},
		{"al026", "wo005", "状态流转", "维修派单", "完工回访", "u005", "吴维修", "维修主管", "制冷剂补加完成，空调恢复正常制冷", "", "", now.Add(-72 * time.Hour)},
		{"al027", "wo005", "补录补充", "", "", "u004", "周管家", "客服管家", "维修现场照片及温度检测数据归档", "", "", now.Add(-60 * time.Hour)},
		{"al028", "wo005", "越权操作", "", "", "u001", "赵登记", "报修登记员", "尝试在完工回访阶段编辑工单", "越权：报修登记员无权编辑工单基础信息", "", now.Add(-48 * time.Hour)},
		{"al029", "wo005", "状态流转", "完工回访", "已复查", "u006", "郑项目", "项目经理", "连续3天回访，业主均满意，确认复查通过", "", "", now.Add(-3 * time.Hour)},
		{"al030", "wo005", "状态流转", "已复查", "已归档", "u003", "孙复核", "物业服务中心复核负责人",
			"【状态持久化】已归档：工单进入最终态，stage=已归档，所有角色8项can_*动作全false，仅职责范围内可只读查看，禁止补正/流转/批量处理",
			"", "", now.Add(-30 * time.Minute)},
	}

	for _, a := range auditLogs {
		_, err := tx.Exec(`INSERT INTO audit_logs(id, work_order_id, action, previous_status, new_status,
			operator_id, operator_name, operator_role, remark, failure_reason, exception_reason, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
			a.id, a.woID, a.action, a.prevStatus, a.newStatus, a.opID, a.opName, a.opRole, a.remark, a.failReason, a.excReason, a.createdAt)
		if err != nil {
			log.Fatal("insert audit:", err)
		}
	}

	attachments := []struct {
		id, woID, fileName, fileURL, fileType, source, uploadedBy string
		uploadedAt                                                time.Time
	}{
		{"at001", "wo002", "门禁照片.jpg", "/uploads/wo002_door.jpg", "image/jpeg", "补录记录", "u004", now.Add(-28 * time.Hour)},
		{"at002", "wo003", "电梯铭牌.jpg", "/uploads/wo003_elev1.jpg", "image/jpeg", "补录记录", "u004", now.Add(-50 * time.Hour)},
		{"at003", "wo003", "轴承磨损照片.jpg", "/uploads/wo003_bearing.jpg", "image/jpeg", "原始记录", "u005", now.Add(-20 * time.Hour)},
		{"at004", "wo004", "维修后路灯.jpg", "/uploads/wo004_light.jpg", "image/jpeg", "原始记录", "u005", now.Add(-24 * time.Hour)},
		{"at005", "wo005", "空调铭牌.jpg", "/uploads/wo005_ac1.jpg", "image/jpeg", "补录记录", "u004", now.Add(-92 * time.Hour)},
		{"at006", "wo005", "维修现场.jpg", "/uploads/wo005_repair.jpg", "image/jpeg", "原始记录", "u005", now.Add(-72 * time.Hour)},
		{"at007", "wo005", "温度检测报告.jpg", "/uploads/wo005_temp.jpg", "image/jpeg", "补录记录", "u004", now.Add(-60 * time.Hour)},
	}

	for _, a := range attachments {
		_, err := tx.Exec(`INSERT INTO attachments(id, work_order_id, file_name, file_url, file_type, source, uploaded_by, uploaded_at)
			VALUES(?,?,?,?,?,?,?,?)`, a.id, a.woID, a.fileName, a.fileURL, a.fileType, a.source, a.uploadedBy, a.uploadedAt)
		if err != nil {
			log.Fatal("insert attachment:", err)
		}
	}

	if err := tx.Commit(); err != nil {
		log.Fatal("commit seed:", err)
	}
	log.Println("Seed data inserted successfully")
}

func GetUserByID(id string) (map[string]interface{}, error) {
	row := DB.QueryRow("SELECT id, username, name, role FROM users WHERE id = ?", id)
	user := make(map[string]interface{})
	var uid, uname, name, role string
	err := row.Scan(&uid, &uname, &name, &role)
	if err != nil {
		return nil, err
	}
	user["id"] = uid
	user["username"] = uname
	user["name"] = name
	user["role"] = role
	return user, nil
}

func GetUserByUsername(username string) (map[string]interface{}, error) {
	row := DB.QueryRow("SELECT id, username, password, name, role FROM users WHERE username = ?", username)
	user := make(map[string]interface{})
	var uid, uname, pwd, name, role string
	err := row.Scan(&uid, &uname, &pwd, &name, &role)
	if err != nil {
		return nil, err
	}
	user["id"] = uid
	user["username"] = uname
	user["password"] = pwd
	user["name"] = name
	user["role"] = role
	return user, nil
}

func Exists(query string, args ...interface{}) bool {
	var dummy interface{}
	err := DB.QueryRow(query, args...).Scan(&dummy)
	return err == nil || err != sql.ErrNoRows
}
