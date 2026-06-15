package database

import (
	"fmt"
	"log"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"xfjyz-inspection/internal/models"
)

func SeedData() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		log.Println("演示数据已存在，跳过初始化")
		return nil
	}

	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	users := []struct {
		username string
		password string
		name     string
		role     models.Role
		station  string
	}{
		{"clerk_zh", "123456", "张思远（消防文员）", models.RoleClerk, "中山路消防救援站"},
		{"clerk_he", "123456", "李文静（消防文员）", models.RoleClerk, "黄河路消防救援站"},
		{"supervisor_zh", "123456", "王建国（防火监督员）", models.RoleSupervisor, "中山路消防救援站"},
		{"supervisor_he", "123456", "赵明辉（防火监督员）", models.RoleSupervisor, "黄河路消防救援站"},
		{"leader_zh", "123456", "刘志强（站点负责人）", models.RoleStationChief, "中山路消防救援站"},
		{"leader_he", "123456", "陈大勇（站点负责人）", models.RoleStationChief, "黄河路消防救援站"},
	}

	userIDs := make(map[string]string)
	for _, u := range users {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(u.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		id := uuid.NewString()
		userIDs[u.username] = id
		_, err = tx.Exec(
			"INSERT INTO users (id, username, password, name, role, station) VALUES (?, ?, ?, ?, ?, ?)",
			id, u.username, string(hashedPassword), u.name, u.role, u.station,
		)
		if err != nil {
			return fmt.Errorf("创建用户 %s 失败: %w", u.username, err)
		}
	}

	today := time.Now()

	type DemoOrder struct {
		orderNo        string
		station        string
		equipmentName  string
		equipmentModel string
		inspectionDate string
		inspector      string
		status         models.InspectionStatus
		currentHandler string
		dueDate        string
		isOverdue      int
		hasInspection  bool
		hasLoss        bool
		hasSupplement  bool
		importBatchNo  string
		importSource   string
		version        int
		lastHandler    string
		lastOpinion    string
		history        []struct {
			handler     string
			handlerRole models.Role
			action      string
			actionKey   string
			actionLabel string
			fromStatus  models.InspectionStatus
			toStatus    models.InspectionStatus
			opinion     string
			evidence    string
		}
	}

	demoOrders := []DemoOrder{
		{
			orderNo: "XJ-ZS-2024-0001", station: "中山路消防救援站",
			equipmentName: "干粉灭火器 MFZ/ABC4", equipmentModel: "MFZ/ABC4 4kg手提式",
			inspectionDate: today.AddDate(0, 0, -3).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusPending, currentHandler: "supervisor_zh",
			dueDate: today.AddDate(0, 0, 5).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: false,
			importBatchNo: "BATCH-2024-06-A01", importSource: "6月离线台账第一批",
			version: 1, lastHandler: "clerk_zh", lastOpinion: "已录入巡检和损耗信息，待监督员接单",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "文员录入巡检单", "6月离线台账截图存档"},
			},
		},
		{
			orderNo: "XJ-ZS-2024-0002", station: "中山路消防救援站",
			equipmentName: "有衬里消防水带 DN65", equipmentModel: "DN65-25-2.5MPa",
			inspectionDate: today.AddDate(0, 0, -2).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusAccepted, currentHandler: "leader_zh",
			dueDate: today.AddDate(0, 0, 3).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-06-A01", importSource: "6月离线台账第一批",
			version: 2, lastHandler: "supervisor_zh", lastOpinion: "三项齐全，同意接单",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "文员录入巡检单", "6月离线台账截图存档"},
				{"supervisor_zh", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "巡检、损耗、补充三项信息齐全", "现场核验照片3张"},
			},
		},
		{
			orderNo: "XJ-ZS-2024-0003", station: "中山路消防救援站",
			equipmentName: "消防应急照明灯", equipmentModel: "BXW6229 双头LED",
			inspectionDate: today.AddDate(0, 0, -10).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusPending, currentHandler: "clerk_zh",
			dueDate: today.AddDate(0, 0, -2).Format("2006-01-02"), isOverdue: 1,
			hasInspection: true, hasLoss: false, hasSupplement: false,
			importBatchNo: "BATCH-2024-06-A01", importSource: "6月离线台账第一批",
			version: 2, lastHandler: "supervisor_zh", lastOpinion: "缺少损耗和补充，请文员补正",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "文员录入巡检单", "台账记录"},
				{"supervisor_zh", models.RoleSupervisor, "退回文员", "return_clerk", "退回文员", models.StatusPending, models.StatusPending, "缺少损耗登记和补充确认材料，请补正", "核验清单"},
			},
		},
		{
			orderNo: "XJ-ZS-2024-0004", station: "中山路消防救援站",
			equipmentName: "消防水泵接合器", equipmentModel: "SQD100-1.6 地上式",
			inspectionDate: today.AddDate(0, 0, -5).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusAccepted, currentHandler: "supervisor_zh",
			dueDate: today.AddDate(0, 0, 4).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: false,
			importBatchNo: "BATCH-2024-06-A01", importSource: "系统录入",
			version: 3, lastHandler: "leader_zh", lastOpinion: "补充确认缺失，请监督员复核",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "文员录入", "录入确认单"},
				{"supervisor_zh", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "巡检和损耗齐全", "现场照片2张"},
				{"leader_zh", models.RoleStationChief, "退回监督员", "return_supervisor", "退回监督员", models.StatusAccepted, models.StatusAccepted, "缺少补充确认签字，请监督员核实", "复核意见扫描件"},
			},
		},
		{
			orderNo: "XJ-ZS-2024-0005", station: "中山路消防救援站",
			equipmentName: "室内消火栓箱组合", equipmentModel: "SG24A65Z-J 单栓带卷盘",
			inspectionDate: today.AddDate(0, 0, -12).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusPassed, currentHandler: "",
			dueDate: today.AddDate(0, 0, -4).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-05-A02", importSource: "5月离线台账第二批",
			version: 3, lastHandler: "leader_zh", lastOpinion: "三项齐全，已验收通过",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "5月台账录入", "离线台账PDF"},
				{"supervisor_zh", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "材料齐全，接单", "核验记录"},
				{"leader_zh", models.RoleStationChief, "验收通过", "pass", "验收通过", models.StatusAccepted, models.StatusPassed, "全部核验通过，同意验收", "验收签字单扫描件"},
			},
		},
		{
			orderNo: "XJ-HH-2024-0001", station: "黄河路消防救援站",
			equipmentName: "感烟火灾探测器", equipmentModel: "JTY-GD-3002B 光电式",
			inspectionDate: today.AddDate(0, 0, -6).Format("2006-01-02"), inspector: "李文静",
			status: models.StatusPending, currentHandler: "supervisor_he",
			dueDate: today.AddDate(0, 0, 2).Format("2006-01-02"), isOverdue: 0,
			hasInspection: false, hasLoss: false, hasSupplement: false,
			importBatchNo: "BATCH-2024-06-B01", importSource: "6月离线台账第一批",
			version: 1, lastHandler: "clerk_he", lastOpinion: "待录入巡检详情",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_he", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "导入创建单据", "6月第一批台账导入"},
			},
		},
		{
			orderNo: "XJ-HH-2024-0002", station: "黄河路消防救援站",
			equipmentName: "正压式空气呼吸器", equipmentModel: "RHZK6.8CT 碳纤维气瓶",
			inspectionDate: today.AddDate(0, 0, -8).Format("2006-01-02"), inspector: "李文静",
			status: models.StatusAccepted, currentHandler: "leader_he",
			dueDate: today.AddDate(0, 0, -1).Format("2006-01-02"), isOverdue: 1,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-06-B01", importSource: "6月离线台账第一批",
			version: 2, lastHandler: "supervisor_he", lastOpinion: "三项齐全，待负责人复核",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_he", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "文员录入", "台账扫描件"},
				{"supervisor_he", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "三项齐全，压力值正常", "气瓶检测报告照片"},
			},
		},
		{
			orderNo: "XJ-HH-2024-0003", station: "黄河路消防救援站",
			equipmentName: "木质隔热防火门", equipmentModel: "GFM-1023 甲级单扇",
			inspectionDate: today.AddDate(0, 0, -1).Format("2006-01-02"), inspector: "李文静",
			status: models.StatusPending, currentHandler: "clerk_he",
			dueDate: today.AddDate(0, 0, 6).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: false, hasSupplement: false,
			importBatchNo: "BATCH-2024-06-B01", importSource: "系统录入",
			version: 2, lastHandler: "supervisor_he", lastOpinion: "损耗和补充缺失",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_he", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "录入创建", "验收单扫描件"},
				{"supervisor_he", models.RoleSupervisor, "退回文员", "return_clerk", "退回文员", models.StatusPending, models.StatusPending, "防火门损耗登记和补充确认缺失", "核验清单说明"},
			},
		},
		{
			orderNo: "XJ-HH-2024-0004", station: "黄河路消防救援站",
			equipmentName: "消防水泵机组", equipmentModel: "XBD5/20G-L 立式多级",
			inspectionDate: today.AddDate(0, 0, -15).Format("2006-01-02"), inspector: "李文静",
			status: models.StatusPassed, currentHandler: "",
			dueDate: today.AddDate(0, 0, -7).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-05-B02", importSource: "5月离线台账第二批",
			version: 3, lastHandler: "leader_he", lastOpinion: "验收通过",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_he", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "台账录入", "5月第二批台账"},
				{"supervisor_he", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "水泵压力测试合格", "测试数据记录表"},
				{"leader_he", models.RoleStationChief, "验收通过", "pass", "验收通过", models.StatusAccepted, models.StatusPassed, "全部核验通过，归档", "签字版验收报告"},
			},
		},
		{
			orderNo: "XJ-ZS-2024-0006", station: "中山路消防救援站",
			equipmentName: "二氧化碳灭火器", equipmentModel: "MT/3 手提式3kg",
			inspectionDate: today.AddDate(0, 0, -4).Format("2006-01-02"), inspector: "张思远",
			status: models.StatusPending, currentHandler: "supervisor_zh",
			dueDate: today.AddDate(0, 0, 1).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-06-A01", importSource: "系统录入",
			version: 1, lastHandler: "clerk_zh", lastOpinion: "材料齐全待监督员接单",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_zh", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "录入完成，三项齐全", "CO2检测报告截图"},
			},
		},
		{
			orderNo: "XJ-HH-2024-0005", station: "黄河路消防救援站",
			equipmentName: "疏散指示标志灯", equipmentModel: "BXW6226 自发光型",
			inspectionDate: today.AddDate(0, 0, -2).Format("2006-01-02"), inspector: "李文静",
			status: models.StatusAccepted, currentHandler: "leader_he",
			dueDate: today.AddDate(0, 0, 5).Format("2006-01-02"), isOverdue: 0,
			hasInspection: true, hasLoss: true, hasSupplement: true,
			importBatchNo: "BATCH-2024-06-B01", importSource: "系统录入",
			version: 2, lastHandler: "supervisor_he", lastOpinion: "三项齐全，待复核",
			history: []struct {
				handler     string
				handlerRole models.Role
				action      string
				actionKey   string
				actionLabel string
				fromStatus  models.InspectionStatus
				toStatus    models.InspectionStatus
				opinion     string
				evidence    string
			}{
				{"clerk_he", models.RoleClerk, "创建单据", "create", "创建单据", "", models.StatusPending, "录入完成", "现场布置图"},
				{"supervisor_he", models.RoleSupervisor, "接单", "accept", "接单", models.StatusPending, models.StatusAccepted, "指示亮度合格，布置位置正确", "现场抽查照片"},
			},
		},
	}

	orderIDMap := make(map[string]string)

	for _, o := range demoOrders {
		orderID := uuid.NewString()
		orderIDMap[o.orderNo] = orderID
		_, err = tx.Exec(
			`INSERT INTO inspection_orders (id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, last_handler, last_opinion, version, created_at, updated_at, due_date, is_overdue, import_batch_no, import_source, source)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, o.orderNo, o.station, o.equipmentName, o.equipmentModel, o.inspectionDate, o.inspector,
			o.status, o.currentHandler, o.lastHandler, o.lastOpinion, o.version,
			today.AddDate(0, 0, -5), today, o.dueDate, o.isOverdue, o.importBatchNo, o.importSource, o.importSource,
		)
		if err != nil {
			return fmt.Errorf("创建巡检单 %s 失败: %w", o.orderNo, err)
		}

		if o.hasInspection {
			_, err = tx.Exec(
				`INSERT INTO inspection_records (id, order_id, check_items, check_result, evidence, remark, completed)
				 VALUES (?, ?, ?, ?, ?, ?, 1)`,
				uuid.NewString(), orderID,
				fmt.Sprintf("%s巡检项目：外观检查、压力/性能测试、有效期验证、配件完整性", o.equipmentName),
				"外观完好无锈蚀、性能参数达标、有效期合规、配件齐全无缺失",
				"["+fmt.Sprintf(`{"name":"%s-现场核验照片.jpg","url":"/uploads/%s-inspection-1.jpg"},{"name":"%s-检测报告.pdf","url":"/uploads/%s-inspection-2.pdf"}`, o.equipmentName, o.orderNo, o.equipmentName, o.orderNo)+"]",
				"巡检结果正常，符合标准要求",
			)
			if err != nil {
				return err
			}
		}

		if o.hasLoss {
			_, err = tx.Exec(
				`INSERT INTO loss_records (id, order_id, loss_items, loss_reason, evidence, remark, completed)
				 VALUES (?, ?, ?, ?, ?, ?, 1)`,
				uuid.NewString(), orderID,
				"无异常损耗项目登记",
				"本次巡检周期内正常使用，无损坏、无丢失、无异常磨损",
				"["+fmt.Sprintf(`{"name":"%s-损耗盘点表.jpg","url":"/uploads/%s-loss.jpg"}`, o.equipmentName, o.orderNo)+"]",
				"损耗登记完成，无异常情况",
			)
			if err != nil {
				return err
			}
		}

		if o.hasSupplement {
			_, err = tx.Exec(
				`INSERT INTO supplement_confirms (id, order_id, confirm_items, confirm_result, evidence, remark, completed)
				 VALUES (?, ?, ?, ?, ?, ?, 1)`,
				uuid.NewString(), orderID,
				"台账数量核对、器材状态确认、负责人签字确认",
				"数量与台账一致、器材状态良好、站点负责人已签字确认",
				"["+fmt.Sprintf(`{"name":"%s-签字确认单.jpg","url":"/uploads/%s-supplement.jpg"}`, o.equipmentName, o.orderNo)+"]",
				"补充确认流程完成，全部核对通过",
			)
			if err != nil {
				return err
			}
		}

		for _, h := range o.history {
			_, err = tx.Exec(
				`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, is_batch)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
				uuid.NewString(), orderID, h.handler, h.handlerRole, h.action, h.actionKey, h.actionLabel,
				h.fromStatus, h.toStatus, h.opinion, h.evidence,
			)
			if err != nil {
				return err
			}
		}

		if o.status == models.StatusPassed {
			_, err = tx.Exec(
				`INSERT INTO audit_notes (id, order_id, content, created_by)
				 VALUES (?, ?, ?, ?)`,
				uuid.NewString(), orderID,
				fmt.Sprintf("【%s】巡检单已完成全部闭环流程（待接单→已接单→验收通过），单据状态：验收通过，版本号：v%d，归档备查。",
					o.equipmentName, o.version),
				"system",
			)
			if err != nil {
				return err
			}
		}

		if o.isOverdue == 1 || !o.hasInspection || !o.hasLoss || !o.hasSupplement {
			reasons := []struct {
				r    string
				mod  string
				user string
			}{}
			if o.isOverdue == 1 {
				reasons = append(reasons, struct {
					r    string
					mod  string
					user string
				}{fmt.Sprintf("已超过处理截止日期 %s，请尽快处理", o.dueDate), "系统校验", "system"})
			}
			if !o.hasInspection {
				reasons = append(reasons, struct {
					r    string
					mod  string
					user string
				}{"器材巡检记录模块缺失，请补正巡检结果、巡检员和日期", "inspection", "system"})
			}
			if !o.hasLoss {
				reasons = append(reasons, struct {
					r    string
					mod  string
					user string
				}{"损耗登记模块缺失，请补正损耗类型、原因和数量", "loss", "system"})
			}
			if !o.hasSupplement {
				reasons = append(reasons, struct {
					r    string
					mod  string
					user string
				}{"补充确认模块缺失，请补正确认日期、确认人和数量", "supplement", "system"})
			}
			for _, r := range reasons {
				_, err = tx.Exec(
					`INSERT INTO exception_reasons (id, order_id, reason, module, created_by)
					 VALUES (?, ?, ?, ?, ?)`,
					uuid.NewString(), orderID, r.r, r.mod, r.user,
				)
				if err != nil {
					return err
				}
			}
		}
	}

	batches := []struct {
		batchNo  string
		source   string
		total    int
		success  int
		fail     int
		createBy string
	}{
		{"BATCH-2024-05-A02", "5月离线台账第二批（中山路）", 3, 3, 0, "clerk_zh"},
		{"BATCH-2024-05-B02", "5月离线台账第二批（黄河路）", 2, 2, 0, "clerk_he"},
		{"BATCH-2024-06-A01", "6月离线台账第一批（中山路）", 6, 6, 0, "clerk_zh"},
		{"BATCH-2024-06-B01", "6月离线台账第一批（黄河路）", 5, 5, 0, "clerk_he"},
	}
	for _, b := range batches {
		_, err = tx.Exec(
			`INSERT INTO import_batches (batch_no, source, total_count, success_count, fail_count, created_by)
			 VALUES (?, ?, ?, ?, ?, ?)`,
			b.batchNo, b.source, b.total, b.success, b.fail, b.createBy,
		)
		if err != nil {
			return err
		}
	}

	if err = tx.Commit(); err != nil {
		return fmt.Errorf("提交演示数据事务失败: %w", err)
	}

	log.Println("演示数据初始化完成：6 个用户、11 条巡检单（覆盖全部场景）、4 个导入批次")
	return nil
}
