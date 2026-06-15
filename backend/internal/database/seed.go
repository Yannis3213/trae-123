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
		{"clerk01", "123456", "张文员", models.RoleClerk, "第一消防救援站"},
		{"clerk02", "123456", "李文员", models.RoleClerk, "第二消防救援站"},
		{"supervisor01", "123456", "王监督员", models.RoleSupervisor, "第一消防救援站"},
		{"supervisor02", "123456", "赵监督员", models.RoleSupervisor, "第二消防救援站"},
		{"chief01", "123456", "刘站长", models.RoleStationChief, "第一消防救援站"},
		{"chief02", "123456", "陈站长", models.RoleStationChief, "第二消防救援站"},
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
	demoOrders := []struct {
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
	}{
		{"INS-2024-001", "第一消防救援站", "干粉灭火器", "MFZ/ABC4", today.AddDate(0, 0, -3).Format("2006-01-02"), "张巡检", models.StatusPending, "supervisor01", today.AddDate(0, 0, 5).Format("2006-01-02"), 0, true, true, true, "BATCH-2024-001", "离线台账"},
		{"INS-2024-002", "第一消防救援站", "消防水带", "DN65-25", today.AddDate(0, 0, -2).Format("2006-01-02"), "张巡检", models.StatusAccepted, "chief01", today.AddDate(0, 0, 3).Format("2006-01-02"), 0, true, true, false, "BATCH-2024-001", "离线台账"},
		{"INS-2024-003", "第一消防救援站", "应急照明灯", "BXW6229", today.AddDate(0, 0, -10).Format("2006-01-02"), "李巡检", models.StatusPending, "supervisor01", today.AddDate(0, 0, -2).Format("2006-01-02"), 1, true, false, false, "BATCH-2024-001", "离线台账"},
		{"INS-2024-004", "第二消防救援站", "消火栓", "SN65", today.AddDate(0, 0, -1).Format("2006-01-02"), "王巡检", models.StatusPassed, "", today.AddDate(0, 0, 7).Format("2006-01-02"), 0, true, true, true, "BATCH-2024-002", "系统录入"},
		{"INS-2024-005", "第二消防救援站", "烟雾报警器", "JTY-GD-3002", today.AddDate(0, 0, -5).Format("2006-01-02"), "赵巡检", models.StatusPending, "supervisor02", today.AddDate(0, 0, 1).Format("2006-01-02"), 0, false, false, false, "BATCH-2024-002", "系统录入"},
		{"INS-2024-006", "第二消防救援站", "正压式空气呼吸器", "RHZK6.8CT", today.AddDate(0, 0, -7).Format("2006-01-02"), "孙巡检", models.StatusAccepted, "chief02", today.AddDate(0, 0, -1).Format("2006-01-02"), 1, true, true, true, "BATCH-2024-002", "离线台账"},
		{"INS-2024-007", "第一消防救援站", "消防水泵", "XBD5/20", today.AddDate(0, 0, -4).Format("2006-01-02"), "张巡检", models.StatusPending, "supervisor01", today.AddDate(0, 0, 4).Format("2006-01-02"), 0, true, false, false, "BATCH-2024-001", "系统录入"},
		{"INS-2024-008", "第二消防救援站", "防火门", "GFM-1", today.AddDate(0, 0, -1).Format("2006-01-02"), "王巡检", models.StatusAccepted, "chief02", today.AddDate(0, 0, 2).Format("2006-01-02"), 0, true, false, false, "BATCH-2024-002", "离线台账"},
	}

	for _, o := range demoOrders {
		orderID := uuid.NewString()
		_, err = tx.Exec(
			`INSERT INTO inspection_orders (id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, last_handler, last_opinion, version, created_at, updated_at, due_date, is_overdue, import_batch_no, import_source)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, o.orderNo, o.station, o.equipmentName, o.equipmentModel, o.inspectionDate, o.inspector,
			o.status, o.currentHandler, "", "", 1,
			today.AddDate(0, 0, -5), today, o.dueDate, o.isOverdue, o.importBatchNo, o.importSource,
		)
		if err != nil {
			return fmt.Errorf("创建巡检单 %s 失败: %w", o.orderNo, err)
		}

		if o.hasInspection {
			_, err = tx.Exec(
				`INSERT INTO inspection_records (id, order_id, check_items, check_result, evidence, remark, completed)
				 VALUES (?, ?, ?, ?, ?, ?, 1)`,
				uuid.NewString(), orderID,
				"外观检查、压力检查、有效期检查、配件完整性",
				"外观完好、压力正常、在有效期内、配件齐全",
				"[" + fmt.Sprintf(`{"name":"%s现场照片.jpg","url":"/uploads/%s-inspection.jpg"}`, o.equipmentName, o.orderNo) + "]",
				"巡检正常",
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
				"无损耗",
				"正常使用，无异常损耗",
				"[]",
				"无需登记损耗",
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
				"数量核对、状态确认、签字确认",
				"数量正确、状态良好、已签字",
				"[" + fmt.Sprintf(`{"name":"%s确认签字.jpg","url":"/uploads/%s-sign.jpg"}`, o.equipmentName, o.orderNo) + "]",
				"补充确认完成",
			)
			if err != nil {
				return err
			}
		}

		if o.status == models.StatusAccepted || o.status == models.StatusPassed {
			_, err = tx.Exec(
				`INSERT INTO processing_records (id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				uuid.NewString(), orderID, "supervisor01", models.RoleSupervisor, "接单处理",
				models.StatusPending, models.StatusAccepted, "材料齐全，接单处理",
				"已核对巡检记录和损耗登记",
			)
			if err != nil {
				return err
			}
		}

		if o.status == models.StatusPassed {
			_, err = tx.Exec(
				`INSERT INTO processing_records (id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				uuid.NewString(), orderID, "chief01", models.RoleStationChief, "复核通过",
				models.StatusAccepted, models.StatusPassed, "复核通过，证据齐全",
				"已核对补充确认材料",
			)
			if err != nil {
				return err
			}
			_, err = tx.Exec(
				`INSERT INTO audit_notes (id, order_id, content, created_by)
				 VALUES (?, ?, ?, ?)`,
				uuid.NewString(), orderID, "该单据已完成全部流程，归档备查", "admin",
			)
			if err != nil {
				return err
			}
		}

		if o.isOverdue == 1 || !o.hasInspection || !o.hasLoss {
			reasons := []string{}
			if o.isOverdue == 1 {
				reasons = append(reasons, "已超过处理期限")
			}
			if !o.hasInspection {
				reasons = append(reasons, "缺少器材巡检记录")
			}
			if !o.hasLoss {
				reasons = append(reasons, "缺少损耗登记信息")
			}
			for _, r := range reasons {
				_, err = tx.Exec(
					`INSERT INTO exception_reasons (id, order_id, reason, module, created_by)
					 VALUES (?, ?, ?, ?, ?)`,
					uuid.NewString(), orderID, r, "系统校验", "system",
				)
				if err != nil {
					return err
				}
			}
		}
	}

	batches := []struct {
		batchNo string
		source  string
		total   int
		success int
		fail    int
	}{
		{"BATCH-2024-001", "离线台账", 4, 4, 0},
		{"BATCH-2024-002", "系统录入", 4, 4, 0},
	}
	for _, b := range batches {
		_, err = tx.Exec(
			`INSERT INTO import_batches (batch_no, source, total_count, success_count, fail_count, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`,
			b.batchNo, b.source, b.total, b.success, b.fail, "clerk01", today,
		)
		if err != nil {
			return err
		}
	}

	if err = tx.Commit(); err != nil {
		return err
	}

	log.Println("演示数据初始化完成")
	log.Println("测试账号:")
	log.Println("  消防文员: clerk01 / 123456 (第一消防救援站)")
	log.Println("  消防文员: clerk02 / 123456 (第二消防救援站)")
	log.Println("  防火监督员: supervisor01 / 123456 (第一消防救援站)")
	log.Println("  防火监督员: supervisor02 / 123456 (第二消防救援站)")
	log.Println("  站点负责人: chief01 / 123456 (第一消防救援站)")
	log.Println("  站点负责人: chief02 / 123456 (第二消防救援站)")
	return nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
