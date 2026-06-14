package seed

import (
	"database/sql"
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"

	"first-inspection-system/config"
)

func hash(pwd string) string {
	b, _ := bcrypt.GenerateFromPassword([]byte(pwd), bcrypt.DefaultCost)
	return string(b)
}

type userSeed struct {
	id       string
	username string
	password string
	realName string
	role     config.Role
}

var users = []userSeed{
	{"u-mat-001", "mat01", "123456", "张伟（物料员）", config.RoleMaterialStaff},
	{"u-mat-002", "mat02", "123456", "李娜（物料员）", config.RoleMaterialStaff},
	{"u-qe-001", "qe01", "123456", "王强（品质工程师）", config.RoleQualityEngineer},
	{"u-qe-002", "qe02", "123456", "刘芳（品质工程师）", config.RoleQualityEngineer},
	{"u-pm-001", "pm01", "123456", "陈磊（生产经理）", config.RoleProductionMgr},
}

func SeedDB(db *sql.DB) error {
	var count int
	db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		log.Println("Seed already applied, skipping")
		return nil
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	for _, u := range users {
		_, err := tx.Exec(
			"INSERT INTO users(id, username, password, real_name, role, create_at) VALUES (?,?,?,?,?,?)",
			u.id, u.username, hash(u.password), u.realName, u.role, time.Now(),
		)
		if err != nil {
			tx.Rollback()
			return err
		}
	}

	now := time.Now()

	inspections := []struct {
		id, no, mcode, mname, spec, batch, line, wno   string
		qty                                            int
		status                                         config.InspectionStatus
		initiator, initiatorName, handler, handlerName string
		initiateTime, deadline                         time.Time
		version                                        int
		archived                                       bool
		result, defect                                 string
	}{
		{
			id: "insp-normal-001", no: "FJ20240601-N001",
			mcode: "CAP-0402-104", mname: "贴片电容 0402 100nF", spec: "0402 10% 16V",
			batch: "B2024060101", line: "SMT-A01", wno: "WO202406001", qty: 5000,
			status:    config.StatusPendingVerify,
			initiator: "u-mat-001", initiatorName: "张伟（物料员）",
			handler: "u-qe-001", handlerName: "王强（品质工程师）",
			initiateTime: now.Add(-2 * time.Hour),
			deadline:     now.Add(46 * time.Hour),
			version:      1, archived: false,
		},
		{
			id: "insp-normal-002", no: "FJ20240601-N002",
			mcode: "RES-0603-1K", mname: "贴片电阻 0603 1KΩ", spec: "0603 1% 1/10W",
			batch: "B2024060102", line: "SMT-A02", wno: "WO202406002", qty: 8000,
			status:    config.StatusVerifyCompleted,
			initiator: "u-mat-001", initiatorName: "张伟（物料员）",
			handler: "u-pm-001", handlerName: "陈磊（生产经理）",
			initiateTime: now.Add(-20 * time.Hour),
			deadline:     now.Add(28 * time.Hour),
			version:      2, archived: false,
			result: "合格", defect: "",
		},
		{
			id: "insp-material-001", no: "FJ20240602-M001",
			mcode: "IC-MCU-STM32F103", mname: "微控制器 STM32F103C8T6", spec: "LQFP-48 72MHz",
			batch: "B2024060201", line: "SMT-B01", wno: "WO202406003", qty: 2000,
			status:    config.StatusVerifyFailed,
			initiator: "u-mat-002", initiatorName: "李娜（物料员）",
			handler: "u-mat-002", handlerName: "李娜（物料员）",
			initiateTime: now.Add(-10 * time.Hour),
			deadline:     now.Add(38 * time.Hour),
			version:      2, archived: false,
			result: "不合格", defect: "物料批次与领料单不符，缺少 COC 证书",
		},
		{
			id: "insp-overdue-001", no: "FJ20240528-O001",
			mcode: "DIO-1N4148", mname: "开关二极管 1N4148", spec: "DO-35 100V 200mA",
			batch: "B2024052801", line: "SMT-A01", wno: "WO202405088", qty: 10000,
			status:    config.StatusPendingVerify,
			initiator: "u-mat-001", initiatorName: "张伟（物料员）",
			handler: "u-qe-002", handlerName: "刘芳（品质工程师）",
			initiateTime: now.Add(-72 * time.Hour),
			deadline:     now.Add(-24 * time.Hour),
			version:      1, archived: false,
		},
		{
			id: "insp-overdue-002", no: "FJ20240527-O002",
			mcode: "IND-0805-10uH", mname: "功率电感 0805 10µH", spec: "0805 ±20% 1A",
			batch: "B2024052701", line: "SMT-C01", wno: "WO202405077", qty: 3000,
			status:    config.StatusPendingVerify,
			initiator: "u-mat-002", initiatorName: "李娜（物料员）",
			handler: "u-qe-001", handlerName: "王强（品质工程师）",
			initiateTime: now.Add(-96 * time.Hour),
			deadline:     now.Add(-48 * time.Hour),
			version:      1, archived: false,
		},
		{
			id: "insp-conflict-001", no: "FJ20240601-C001",
			mcode: "LED-0603-R", mname: "贴片 LED 0603 红色", spec: "0603 620-630nm 20mA",
			batch: "B2024060103", line: "SMT-B02", wno: "WO202406004", qty: 6000,
			status:    config.StatusVerifyFailed,
			initiator: "u-mat-001", initiatorName: "张伟（物料员）",
			handler: "u-mat-001", handlerName: "张伟（物料员）",
			initiateTime: now.Add(-36 * time.Hour),
			deadline:     now.Add(12 * time.Hour),
			version:      3, archived: false,
			result: "退回补正", defect: "首次送样外观不合格，补正后规格书版本冲突",
		},
		{
			id: "insp-archived-001", no: "FJ20240520-A001",
			mcode: "CRY-16MHz", mname: "无源晶振 16MHz", spec: "HC-49/S ±20ppm 20pF",
			batch: "B2024052001", line: "SMT-A01", wno: "WO202405055", qty: 1500,
			status:    config.StatusArchived,
			initiator: "u-mat-002", initiatorName: "李娜（物料员）",
			initiateTime: now.Add(-240 * time.Hour),
			deadline:     now.Add(-192 * time.Hour),
			version:      4, archived: true,
			result: "合格已归档",
		},
		{
			id: "insp-approaching-001", no: "FJ20240602-AP01",
			mcode: "TR-MOS-IRF540", mname: "N沟道 MOSFET IRF540N", spec: "TO-220 100V 33A",
			batch: "B2024060202", line: "THT-A01", wno: "WO202406005", qty: 800,
			status:    config.StatusPendingVerify,
			initiator: "u-mat-002", initiatorName: "李娜（物料员）",
			handler: "u-qe-002", handlerName: "刘芳（品质工程师）",
			initiateTime: now.Add(-47 * time.Hour),
			deadline:     now.Add(1 * time.Hour),
			version:      1, archived: false,
		},
	}

	for _, insp := range inspections {
		_, err := tx.Exec(`INSERT INTO first_inspections
			(id, inspection_no, material_code, material_name, spec, batch_no, quantity, production_line, work_order_no,
			 status, current_handler_id, current_handler, initiator_id, initiator_name, initiate_time, deadline,
			 version, inspection_result, defect_description, is_archived, archived_at, create_at, update_at)
			VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			insp.id, insp.no, insp.mcode, insp.mname, insp.spec, insp.batch, insp.qty, insp.line, insp.wno,
			insp.status, insp.handler, insp.handlerName, insp.initiator, insp.initiatorName,
			insp.initiateTime, insp.deadline, insp.version, insp.result, insp.defect,
			insp.archived, func() *time.Time {
				if insp.archived {
					t := insp.deadline.Add(4 * time.Hour)
					return &t
				}
				return nil
			}(),
			insp.initiateTime, now,
		)
		if err != nil {
			log.Println("insert insp err:", err)
			tx.Rollback()
			return err
		}
	}

	attachments := []struct {
		id, inspID, fname, ftype, url, by, evType string
		t                                         time.Time
	}{
		{"att-001", "insp-normal-001", "领料单_WO202406001.pdf", "application/pdf", "/uploads/att-001.pdf", "u-mat-001", "evidence_pick", now.Add(-2 * time.Hour)},
		{"att-002", "insp-normal-001", "出厂检验报告_COC.pdf", "application/pdf", "/uploads/att-002.pdf", "u-mat-001", "evidence_coc", now.Add(-2 * time.Hour)},
		{"att-003", "insp-normal-002", "首件测试报告.pdf", "application/pdf", "/uploads/att-003.pdf", "u-qe-001", "evidence_test", now.Add(-18 * time.Hour)},
		{"att-004", "insp-material-001", "领料单_缺COC.pdf", "application/pdf", "/uploads/att-004.pdf", "u-mat-002", "evidence_pick", now.Add(-10 * time.Hour)},
		{"att-005", "insp-overdue-001", "领料单_WO202405088.pdf", "application/pdf", "/uploads/att-005.pdf", "u-mat-001", "evidence_pick", now.Add(-72 * time.Hour)},
		{"att-006", "insp-conflict-001", "不合格外观照片.jpg", "image/jpeg", "/uploads/att-006.jpg", "u-qe-001", "evidence_defect", now.Add(-34 * time.Hour)},
		{"att-007", "insp-conflict-001", "退回补正说明.pdf", "application/pdf", "/uploads/att-007.pdf", "u-mat-001", "evidence_rectify", now.Add(-12 * time.Hour)},
		{"att-008", "insp-approaching-001", "领料单_WO202406005.pdf", "application/pdf", "/uploads/att-008.pdf", "u-mat-002", "evidence_pick", now.Add(-47 * time.Hour)},
	}
	for _, a := range attachments {
		tx.Exec(`INSERT INTO attachments(id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, uploaded_at, evidence_type)
			VALUES (?,?,?,?,?,?,?,?,?)`,
			a.id, a.inspID, a.fname, a.ftype, 102400, a.url, a.by, a.t, a.evType,
		)
	}

	exceptions := []struct {
		id, inspID, code, desc, cat, by string
		t                               time.Time
		resolved                        bool
	}{
		{"ex-001", "insp-material-001", "MAT-001", "缺少 COC 出厂检验证书，物料信息不符", "缺料/缺文件", "u-qe-001", now.Add(-8 * time.Hour), false},
		{"ex-002", "insp-overdue-001", "TMO-001", "品质工程师未按时核验，已逾期 24 小时", "超时/逾期", "u-system", now.Add(-24 * time.Hour), false},
		{"ex-003", "insp-overdue-002", "TMO-002", "核验流程严重超时，责任人：王强（品质工程师）", "超时/逾期", "u-system", now.Add(-48 * time.Hour), false},
		{"ex-004", "insp-conflict-001", "DEF-001", "首件外观检验不合格，亮度超出规格范围", "不良", "u-qe-001", now.Add(-34 * time.Hour), false},
		{"ex-005", "insp-conflict-001", "STA-001", "补正后规格书版本与系统登记版本冲突，需复核", "状态冲突", "u-qe-002", now.Add(-12 * time.Hour), false},
		{"ex-006", "insp-approaching-001", "TMW-001", "即将到期，剩余时间不足 2 小时", "临期预警", "u-system", now, false},
	}
	for _, e := range exceptions {
		tx.Exec(`INSERT INTO exception_reasons(id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at, resolved)
			VALUES (?,?,?,?,?,?,?,?)`,
			e.id, e.inspID, e.code, e.desc, e.cat, e.by, e.t, e.resolved,
		)
	}

	processes := []struct {
		id, inspID, action, from, to, opID, opName, opRole, opinion string
		t                                                           time.Time
		exFlag                                                      bool
		exDesc, handlerID, handlerName                              string
	}{
		{"pr-001", "insp-normal-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-001", "张伟（物料员）", string(config.RoleMaterialStaff), "物料员发起登记，SMT-A01 贴片电容首件待核验", now.Add(-2 * time.Hour), false, "", "u-qe-001", "王强（品质工程师）"},
		{"pr-002", "insp-normal-002", "initiate", "", string(config.StatusPendingVerify), "u-mat-001", "张伟（物料员）", string(config.RoleMaterialStaff), "物料员发起登记", now.Add(-20 * time.Hour), false, "", "u-qe-001", "王强（品质工程师）"},
		{"pr-003", "insp-normal-002", "process_verify", string(config.StatusPendingVerify), string(config.StatusVerifyCompleted), "u-qe-001", "王强（品质工程师）", string(config.RoleQualityEngineer), "首件检测合格，附测试报告，移交生产经理确认归档", now.Add(-18 * time.Hour), false, "", "u-pm-001", "陈磊（生产经理）"},
		{"pr-004", "insp-material-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-002", "李娜（物料员）", string(config.RoleMaterialStaff), "物料员发起登记，缺 COC 但先提交流程", now.Add(-10 * time.Hour), false, "", "u-qe-001", "王强（品质工程师）"},
		{"pr-005", "insp-material-001", "reject_verify", string(config.StatusPendingVerify), string(config.StatusVerifyFailed), "u-qe-001", "王强（品质工程师）", string(config.RoleQualityEngineer), "核验失败：批次不符且缺少 COC 证书，请物料员补齐后重新提交", now.Add(-8 * time.Hour), true, "缺少 COC 出厂检验证书，物料批次与领料单不一致", "u-mat-002", "李娜（物料员）"},
		{"pr-006", "insp-overdue-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-001", "张伟（物料员）", string(config.RoleMaterialStaff), "物料员发起登记", now.Add(-72 * time.Hour), false, "", "u-qe-002", "刘芳（品质工程师）"},
		{"pr-007", "insp-overdue-002", "initiate", "", string(config.StatusPendingVerify), "u-mat-002", "李娜（物料员）", string(config.RoleMaterialStaff), "物料员发起登记", now.Add(-96 * time.Hour), false, "", "u-qe-001", "王强（品质工程师）"},
		{"pr-008", "insp-conflict-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-001", "张伟（物料员）", string(config.RoleMaterialStaff), "物料员发起登记", now.Add(-36 * time.Hour), false, "", "u-qe-001", "王强（品质工程师）"},
		{"pr-009", "insp-conflict-001", "reject_verify", string(config.StatusPendingVerify), string(config.StatusVerifyFailed), "u-qe-001", "王强（品质工程师）", string(config.RoleQualityEngineer), "首件外观不合格，亮度超标，退回补正", now.Add(-34 * time.Hour), true, "外观不合格：亮度 650mcd 超出规格上限 500mcd", "u-mat-001", "张伟（物料员）"},
		{"pr-010", "insp-conflict-001", "submit_verify", string(config.StatusVerifyFailed), string(config.StatusPendingVerify), "u-mat-001", "张伟（物料员）", string(config.RoleMaterialStaff), "已更换批次并补正资料，重新提交核验", now.Add(-24 * time.Hour), false, "", "u-qe-002", "刘芳（品质工程师）"},
		{"pr-011", "insp-conflict-001", "reject_verify", string(config.StatusPendingVerify), string(config.StatusVerifyFailed), "u-qe-002", "刘芳（品质工程师）", string(config.RoleQualityEngineer), "补正后规格书版本 V1.3 与系统登记 V1.2 冲突，请确认", now.Add(-12 * time.Hour), true, "规格书版本冲突：提交 V1.3，系统登记 V1.2", "u-mat-001", "张伟（物料员）"},
		{"pr-012", "insp-archived-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-002", "李娜（物料员）", string(config.RoleMaterialStaff), "物料员发起登记", now.Add(-240 * time.Hour), false, "", "u-qe-002", "刘芳（品质工程师）"},
		{"pr-013", "insp-archived-001", "process_verify", string(config.StatusPendingVerify), string(config.StatusVerifyCompleted), "u-qe-002", "刘芳（品质工程师）", string(config.RoleQualityEngineer), "检验合格", now.Add(-220 * time.Hour), false, "", "u-pm-001", "陈磊（生产经理）"},
		{"pr-014", "insp-archived-001", "confirm_archive", string(config.StatusVerifyCompleted), string(config.StatusArchived), "u-pm-001", "陈磊（生产经理）", string(config.RoleProductionMgr), "复核通过，已归档", now.Add(-192 * time.Hour), false, "", "", ""},
		{"pr-015", "insp-approaching-001", "initiate", "", string(config.StatusPendingVerify), "u-mat-002", "李娜（物料员）", string(config.RoleMaterialStaff), "物料员发起登记，临期预警", now.Add(-47 * time.Hour), false, "", "u-qe-002", "刘芳（品质工程师）"},
	}
	for _, p := range processes {
		var hid, hname sql.NullString
		if p.handlerID != "" {
			hid = sql.NullString{String: p.handlerID, Valid: true}
			hname = sql.NullString{String: p.handlerName, Valid: true}
		}
		tx.Exec(`INSERT INTO process_records
			(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role,
			 process_opinion, deadline, handler_id, handler_name, create_at, exception_flag, exception_desc)
			VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			p.id, p.inspID, p.action, p.from, p.to, p.opID, p.opName, p.opRole,
			p.opinion, nil, hid, hname, p.t, p.exFlag, p.exDesc,
		)
	}

	remarks := []struct {
		id, inspID, remark, opID, opName string
		t                                time.Time
	}{
		{"ar-001", "insp-material-001", "请重点关注该供应商近 3 个月 COC 缺失问题", "u-qe-001", "王强（品质工程师）", now.Add(-8 * time.Hour)},
		{"ar-002", "insp-overdue-001", "月底集中清理逾期单据，已通知责任人", "u-pm-001", "陈磊（生产经理）", now.Add(-2 * time.Hour)},
		{"ar-003", "insp-conflict-001", "规格书版本冲突，已同步采购与供应商核查", "u-qe-002", "刘芳（品质工程师）", now.Add(-12 * time.Hour)},
		{"ar-004", "insp-normal-001", "【批量审计】6 月 15 日品质组集中核验批次，附测试报告与 COC", "u-qe-001", "王强（品质工程师）", now.Add(-1 * time.Hour)},
		{"ar-005", "insp-normal-002", "【批量审计】月底批量归档确认，放行生产", "u-pm-001", "陈磊（生产经理）", now.Add(-1 * time.Hour)},
		{"ar-006", "insp-overdue-002", "【批量审计】逾期拦截：该单已逾期 48 小时，需退回补正后特批", "u-qe-001", "王强（品质工程师）", now.Add(-30 * time.Minute)},
	}
	for _, r := range remarks {
		tx.Exec(`INSERT INTO audit_remarks(id, inspection_id, remark, operator_id, operator_name, create_at)
			VALUES (?,?,?,?,?,?)`,
			r.id, r.inspID, r.remark, r.opID, r.opName, r.t,
		)
	}

	if err := tx.Commit(); err != nil {
		return err
	}
	log.Println("Seed data applied successfully")
	return nil
}
