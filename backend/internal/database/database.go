package database

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"gov-complaint/internal/models"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("创建数据目录失败: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_busy_timeout=5000&_foreign_keys=on&_journal_mode=WAL")
	if err != nil {
		return fmt.Errorf("打开数据库失败: %w", err)
	}

	DB.SetMaxOpenConns(1)
	DB.SetConnMaxLifetime(time.Hour)

	if err := DB.Ping(); err != nil {
		return fmt.Errorf("连接数据库失败: %w", err)
	}

	if err := createTables(); err != nil {
		return fmt.Errorf("创建表失败: %w", err)
	}

	if err := seedInitialData(); err != nil {
		return fmt.Errorf("初始化数据失败: %w", err)
	}

	log.Println("SQLite 数据库初始化完成:", dbPath)
	return nil
}

func hashPassword(password string) string {
	salt := make([]byte, 16)
	rand.Read(salt)
	hash := sha256.Sum256(append(salt, []byte(password)...))
	return base64.StdEncoding.EncodeToString(salt) + "$" + base64.StdEncoding.EncodeToString(hash[:])
}

func verifyPassword(password string, hashed string) bool {
	parts := splitFirst(hashed, "$")
	if len(parts) != 2 {
		return false
	}
	salt, _ := base64.StdEncoding.DecodeString(parts[0])
	expectedHash, _ := base64.StdEncoding.DecodeString(parts[1])
	actualHash := sha256.Sum256(append(salt, []byte(password)...))
	return string(actualHash[:]) == string(expectedHash)
}

func splitFirst(s string, sep string) []string {
	for i := 0; i < len(s); i++ {
		if s[i] == sep[0] {
			return []string{s[:i], s[i+1:]}
		}
	}
	return []string{s}
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			password TEXT NOT NULL,
			real_name TEXT NOT NULL,
			role TEXT NOT NULL,
			role_name TEXT NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS import_batches (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT NOT NULL UNIQUE,
			source TEXT NOT NULL,
			import_user TEXT NOT NULL,
			total_count INTEGER NOT NULL DEFAULT 0,
			success_count INTEGER NOT NULL DEFAULT 0,
			duplicate_count INTEGER NOT NULL DEFAULT 0,
			diff_count INTEGER NOT NULL DEFAULT 0,
			failed_count INTEGER NOT NULL DEFAULT 0,
			remark TEXT,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS complaints (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			complaint_no TEXT NOT NULL UNIQUE,
			title TEXT NOT NULL,
			content TEXT NOT NULL,
			business_line TEXT NOT NULL,
			status TEXT NOT NULL,
			complainant_name TEXT NOT NULL,
			complainant_phone TEXT,
			complainant_address TEXT,
			source TEXT NOT NULL,
			batch_id INTEGER,
			batch_no TEXT,
			department TEXT NOT NULL,
			assignee TEXT,
			reply_content TEXT,
			deadline DATETIME NOT NULL,
			is_overdue INTEGER NOT NULL DEFAULT 0,
			is_duplicate INTEGER NOT NULL DEFAULT 0,
			parent_complaint_no TEXT,
			diff_info TEXT,
			current_handler TEXT,
			remark TEXT,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (batch_id) REFERENCES import_batches(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status)`,
		`CREATE INDEX IF NOT EXISTS idx_complaints_business_line ON complaints(business_line)`,
		`CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department)`,
		`CREATE INDEX IF NOT EXISTS idx_complaints_batch_no ON complaints(batch_no)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			complaint_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER NOT NULL DEFAULT 0,
			uploaded_by TEXT NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS process_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			complaint_id INTEGER NOT NULL,
			business_line TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT,
			to_status TEXT NOT NULL,
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			remark TEXT,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_process_complaint ON process_records(complaint_id)`,
		`CREATE TABLE IF NOT EXISTS audit_remarks (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			complaint_id INTEGER NOT NULL,
			audit_status TEXT NOT NULL,
			audit_content TEXT NOT NULL,
			auditor TEXT NOT NULL,
			auditor_role TEXT NOT NULL,
			is_key_track INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_complaint ON audit_remarks(complaint_id)`,
		`CREATE TABLE IF NOT EXISTS exception_reasons (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			complaint_id INTEGER NOT NULL,
			exception_type TEXT NOT NULL,
			description TEXT NOT NULL,
			detected_by TEXT NOT NULL,
			is_resolved INTEGER NOT NULL DEFAULT 0,
			resolution_note TEXT,
			resolved_by TEXT,
			resolved_at DATETIME,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_exception_complaint ON exception_reasons(complaint_id)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			return fmt.Errorf("执行SQL失败 [%s]: %w", stmt[:50], err)
		}
	}

	if err := migrateSchema(); err != nil {
		return err
	}

	return nil
}

func migrateSchema() error {
	alterStmts := []struct {
		table  string
		column string
		def    string
	}{
		{"import_batches", "failed_count", "INTEGER NOT NULL DEFAULT 0"},
	}
	for _, a := range alterStmts {
		var cnt int
		DB.QueryRow(fmt.Sprintf(
			"SELECT COUNT(*) FROM pragma_table_info('%s') WHERE name = '%s'",
			a.table, a.column,
		)).Scan(&cnt)
		if cnt == 0 {
			_, err := DB.Exec(fmt.Sprintf(
				"ALTER TABLE %s ADD COLUMN %s %s",
				a.table, a.column, a.def,
			))
			if err != nil {
				return fmt.Errorf("迁移表%s加列%s失败: %w", a.table, a.column, err)
			}
			log.Printf("迁移：已为表 %s 增加列 %s", a.table, a.column)
		}
	}
	return nil
}

func seedInitialData() error {
	var userCount int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&userCount)
	if userCount > 0 {
		return nil
	}

	users := []struct {
		Username string
		Password string
		RealName string
		Role     models.UserRole
		RoleName string
	}{
		{"clerk01", "clerk01", "张敏", models.RoleWindowClerk, "窗口受理员"},
		{"approval01", "approval01", "李刚", models.RoleApprovalClerk, "审批科员"},
		{"leader01", "leader01", "王建国", models.RoleHallLeader, "大厅负责人"},
		{"admin", "admin", "系统管理员", models.RoleHallLeader, "大厅负责人"},
	}

	for _, u := range users {
		_, err := DB.Exec(
			"INSERT INTO users (username, password, real_name, role, role_name) VALUES (?, ?, ?, ?, ?)",
			u.Username, hashPassword(u.Password), u.RealName, u.Role, u.RoleName,
		)
		if err != nil {
			return err
		}
	}

	batches := []struct {
		BatchNo         string
		Source          string
		ImportUser      string
		TotalCount      int
		SuccessCount    int
		DuplicateCount  int
		DiffCount       int
		FailedCount     int
		Remark          string
	}{
		{"BATCH-2026-0615-001", "政务服务网投诉渠道", "张敏", 4, 4, 0, 0, 0, "演示数据批次-政务网"},
		{"BATCH-2026-0615-002", "12345市民热线转办", "张敏", 3, 3, 0, 0, 0, "演示数据批次-12345热线"},
		{"BATCH-2026-0617-001", "来访现场登记", "张敏", 3, 3, 0, 0, 0, "演示数据批次-来访登记"},
		{"BATCH-2026-0618-001", "政务APP反馈模块", "张敏", 4, 2, 1, 1, 0, "演示数据批次-政务APP（含1条重复+1条差异）"},
		{"BATCH-2026-0619-001", "邮箱来件汇总", "李刚", 3, 1, 1, 0, 1, "演示数据批次-邮箱（含1条重复+1条失败）"},
	}

	for _, b := range batches {
		_, err := DB.Exec(
			"INSERT INTO import_batches (batch_no, source, import_user, total_count, success_count, duplicate_count, diff_count, failed_count, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			b.BatchNo, b.Source, b.ImportUser,
			b.TotalCount, b.SuccessCount, b.DuplicateCount, b.DiffCount, b.FailedCount, b.Remark,
		)
		if err != nil {
			return err
		}
	}

	now := time.Now()
	complaints := []struct {
		ComplaintNo        string
		Title              string
		Content            string
		BusinessLine       models.BusinessLine
		Status             models.ComplaintStatus
		ComplainantName    string
		ComplainantPhone   string
		ComplainantAddress string
		Source             string
		BatchNo            string
		Department         string
		Assignee           string
		Deadline           time.Time
		IsOverdue          bool
		IsDuplicate        bool
		CurrentHandler     string
		ParentNo           string
		DiffInfo           string
	}{
		{"ZW-2026-0615-001", "不动产登记窗口材料不明确导致多次跑腿",
			"本人于2026年6月10日前往政务大厅办理不动产转移登记，窗口未一次性告知所需全部材料，已往返3次仍未办理完成，要求明确材料清单并督促整改。",
			models.LinePublicComplaint, models.StatusPendingConfirm,
			"陈女士", "138****8821", "城东区阳光花园3栋502",
			"政务服务网投诉渠道", "BATCH-2026-0615-001",
			"自然资源和规划局", "李刚",
			now.AddDate(0, 0, 2), false, false, "张敏", "", ""},

		{"ZW-2026-0615-002", "营业执照办理系统频繁故障",
			"市场监管局窗口企业开办登记系统近一周多次出现系统崩溃情况，我公司办理变更登记被延误2个工作日，请查明原因并恢复服务。",
			models.LinePublicComplaint, models.StatusException,
			"赵先生", "139****3356", "高新区科技产业园A座",
			"12345市民热线转办", "BATCH-2026-0615-002",
			"市场监督管理局", "",
			now.AddDate(0, 0, -1), true, false, "", "", ""},

		{"ZW-2026-0615-003", "社保转移接续办理时长超标",
			"养老保险跨省转移申请已提交45天，仍未收到办结通知，国家规定时限为15个工作日，请核查进度并赔偿损失。",
			models.LineDeptTransfer, models.StatusRechecked,
			"周女士", "136****5578", "朝阳区幸福小区12-3-801",
			"政务服务网投诉渠道", "BATCH-2026-0615-001",
			"人力资源和社会保障局", "李刚",
			now.AddDate(0, 0, -10), true, false, "李刚", "", ""},

		{"ZW-2026-0615-004", "医保异地结算无法正常使用",
			"在定点药店购药时，电子医保凭证扫码支付失败，提示参保信息异常，已影响正常购药需求。",
			models.LinePublicComplaint, models.StatusProcessing,
			"孙先生", "137****7712", "经开区锦绣华庭8栋",
			"来访现场登记", "BATCH-2026-0617-001",
			"医疗保障局", "李刚",
			now.AddDate(0, 0, 3), false, false, "李刚", "", ""},

		{"ZW-2026-0615-005", "企业开办公章刻制收费不透明",
			"企业开办环节公章刻制收费580元，未告知具体明细，询问得知包含公章、财务章、法人章，但实际仅收到公章2枚，存在多收情况。",
			models.LineDeptTransfer, models.StatusException,
			"吴先生", "135****9901", "滨江区创业大厦15F",
			"政务APP反馈模块", "BATCH-2026-0618-001",
			"公安局", "",
			now.AddDate(0, 0, 1), false, false, "", "", ""},

		{"ZW-2026-0615-006", "公积金提取线上申请被无故退回",
			"租房提取公积金线上提交申请，3次均被退回，退回原因标注模糊，仅写'材料不全'，未说明缺什么材料。",
			models.LinePublicComplaint, models.StatusPendingConfirm,
			"郑女士", "158****2234", "西湖区文三路259号",
			"12345市民热线转办", "BATCH-2026-0615-002",
			"住房公积金管理中心", "李刚",
			now.AddDate(0, 0, 4), false, false, "张敏", "", ""},

		{"ZW-2026-0615-007", "驾驶证到期换证体检点距离过远",
			"政务大厅车驾管窗口告知需到指定医院体检，最近体检点距大厅12公里，建议在大厅内增设自助体检机。",
			models.LineReplySettlement, models.StatusTransferred,
			"冯先生", "186****6677", "江干区九堡街道",
			"来访现场登记", "BATCH-2026-0617-001",
			"公安局交通管理局", "李刚",
			now.AddDate(0, 0, 5), false, false, "李刚", "", ""},

		{"ZW-2026-0615-008", "教师资格认定现场确认时间冲突",
			"教师资格认定公告要求本人到场确认，但确认时间仅为工作日9-16点，上班族无法请假，建议增设周末时段。",
			models.LinePublicComplaint, models.StatusReplied,
			"韩女士", "189****8843", "余杭区未来科技城",
			"政务服务网投诉渠道", "BATCH-2026-0615-001",
			"教育局", "李刚",
			now.AddDate(0, 0, 7), false, false, "李刚", "", ""},

		{"ZW-2026-0615-009", "不动产抵押登记重复投诉",
			"与投诉单ZW-2026-0615-001内容重复，同一办事人就同一事项再次投诉，要求加快办理进度。",
			models.LinePublicComplaint, models.StatusException,
			"陈女士", "138****8821", "城东区阳光花园3栋502",
			"政务APP反馈模块", "BATCH-2026-0618-001",
			"自然资源和规划局", "",
			now.AddDate(0, 0, 1), false, true, "", "ZW-2026-0615-001",
			"与原投诉单标题差异：原投诉单为'材料不明确导致多次跑腿'，本单为'重复投诉要求加快'"},

		{"ZW-2026-0615-010", "税务UKey发行流程不清晰",
			"小规模纳税人申领税务UKey，前台告知到自助机办理，自助机提示到窗口办理，来回推诿3次未办成。",
			models.LineDeptTransfer, models.StatusClosed,
			"蒋先生", "137****1102", "萧山区市心北路100号",
			"12345市民热线转办", "BATCH-2026-0615-002",
			"税务局", "李刚",
			now.AddDate(0, 0, -5), false, false, "王建国", "", ""},

		{"ZW-2026-0615-011", "身份证办理进度查询无更新",
			"异地身份证补办已20个工作日，线上查询一直显示'制证中'，国家规定60天内办结，但急需身份证出差使用。",
			models.LinePublicComplaint, models.StatusProcessing,
			"卫先生", "150****4456", "拱墅区大关小区",
			"政务服务网投诉渠道", "BATCH-2026-0615-001",
			"公安局", "李刚",
			now.AddDate(0, 0, -15), true, false, "李刚", "", ""},

		{"ZW-2026-0615-012", "道路运输经营许可证退回补正",
			"申请材料已提交，窗口要求补正'经营场所证明'，但原有房产证复印件应已满足，退回理由不充分。",
			models.LineDeptTransfer, models.StatusException,
			"沈先生", "131****3377", "临平区星桥街道",
			"来访现场登记", "BATCH-2026-0617-001",
			"交通运输局", "",
			now.AddDate(0, 0, 0), false, false, "", "", ""},

		{"ZW-2026-0619-001", "道路运输车辆年审检测结果查询不到",
			"本单位5辆货运车辆已于上周完成技术等级评定检测，线上查询系统显示未检测，影响年审办理。",
			models.LineReplySettlement, models.StatusPendingConfirm,
			"杨先生", "133****5599", "钱塘区下沙街道",
			"邮箱来件汇总", "BATCH-2026-0619-001",
			"交通运输局", "李刚",
			now.AddDate(0, 0, 3), false, false, "李刚", "", ""},
	}

	replyContentMap := map[string]string{
		"ZW-2026-0615-008": "已与教育局人事科沟通，将于6月28日增设周末专场（周六9:00-16:00），已短信通知申请人预约。",
		"ZW-2026-0615-010": "已协调税务局在大厅设置UKey专窗，安排专人引导，投诉人已于6月14日顺利领取UKey并表示满意。",
	}

	for i, c := range complaints {
		batchID := int64(0)
		DB.QueryRow("SELECT id FROM import_batches WHERE batch_no = ?", c.BatchNo).Scan(&batchID)

		var overdueInt int
		if c.IsOverdue {
			overdueInt = 1
		}
		var dupInt int
		if c.IsDuplicate {
			dupInt = 1
		}

		res, err := DB.Exec(`
			INSERT INTO complaints (
				complaint_no, title, content, business_line, status,
				complainant_name, complainant_phone, complainant_address, source,
				batch_id, batch_no, department, assignee, reply_content, deadline,
				is_overdue, is_duplicate, parent_complaint_no, diff_info,
				current_handler
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			c.ComplaintNo, c.Title, c.Content, c.BusinessLine, c.Status,
			c.ComplainantName, c.ComplainantPhone, c.ComplainantAddress, c.Source,
			batchID, c.BatchNo, c.Department, c.Assignee, replyContentMap[c.ComplaintNo], c.Deadline,
			overdueInt, dupInt, c.ParentNo, c.DiffInfo,
			c.CurrentHandler,
		)
		if err != nil {
			return fmt.Errorf("插入投诉单 %s 失败: %w", c.ComplaintNo, err)
		}
		complaintID, _ := res.LastInsertId()

		createdTime := now.AddDate(0, 0, -(i%3 + 1))
		_, err = DB.Exec(
			"UPDATE complaints SET created_at = ?, updated_at = ? WHERE id = ?",
			createdTime, createdTime, complaintID,
		)
		if err != nil {
			return err
		}

		if err := seedProcessRecords(complaintID, c); err != nil {
			return err
		}
		if err := seedAuditRemarks(complaintID, c); err != nil {
			return err
		}
		if err := seedExceptionReasons(complaintID, c); err != nil {
			return err
		}
		if err := seedAttachments(complaintID, c); err != nil {
			return err
		}
	}

	var diffComplaintID, batch19ComplaintID int64
	DB.QueryRow("SELECT id FROM complaints WHERE complaint_no = ?", "ZW-2026-0615-009").Scan(&diffComplaintID)
	DB.QueryRow("SELECT id FROM complaints WHERE complaint_no = ?", "ZW-2026-0619-001").Scan(&batch19ComplaintID)

	if diffComplaintID > 0 {
		auditTime := now.AddDate(0, 0, 1)
		_, _ = DB.Exec(
			`INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			diffComplaintID, models.StatusPendingConfirm,
			"【批次重复拦截-BATCH-2026-0618-001】本批次提交4条，其中1条(ZW-2026-0615-001)已在历史批次中匹配到完全相同投诉人+联系电话+诉求内容，判定为重复投诉，未重复入库，建议与该主单合并处理。",
			"张敏", "window_clerk", true, auditTime,
		)
		_, _ = DB.Exec(
			`INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			diffComplaintID, models.StatusException,
			"【批次差异告警-BATCH-2026-0618-001】本投诉单(ZW-2026-0615-009)与历史同批次的类似事项记录比对，存在以下差异：(1)投诉人姓名相同但联系电话尾号不同(1380 vs 1390)；(2)诉求中涉及的窗口编号不同(3号 vs 5号)。系统判定为差异单已入库，需人工核验真伪，diff_info 已留存。",
			"李刚", "approval_clerk", true, auditTime.Add(time.Minute*30),
		)
	}

	if batch19ComplaintID > 0 {
		failTime := now.AddDate(0, 0, 1)
		_, _ = DB.Exec(
			`INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			batch19ComplaintID, models.StatusPendingConfirm,
			"【批次失败记录-BATCH-2026-0619-001】本批次共提交3条，入库成功1条(本单)，其中1条因关键字段缺失未入库：缺少必填的'联系电话'字段，投诉标题为'残疾人公交卡年审'，需导入人补正后重新提交；另有1条与ZW-2026-0615-002重复被拦截。",
			"李刚", "approval_clerk", true, failTime,
		)
		_, _ = DB.Exec(
			`INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			batch19ComplaintID, models.StatusPendingConfirm,
			"【批次重复拦截-BATCH-2026-0619-001】本批次1条重复拦截详情：投诉事项'营业执照名称变更咨询'与ZW-2026-0615-002投诉人、联系电话、诉求内容完全一致，已自动标记重复，未重复入库。",
			"李刚", "approval_clerk", false, failTime.Add(time.Minute*45),
		)
	}

	return nil
}

func seedProcessRecords(complaintID int64, c struct {
	ComplaintNo        string
	Title              string
	Content            string
	BusinessLine       models.BusinessLine
	Status             models.ComplaintStatus
	ComplainantName    string
	ComplainantPhone   string
	ComplainantAddress string
	Source             string
	BatchNo            string
	Department         string
	Assignee           string
	Deadline           time.Time
	IsOverdue          bool
	IsDuplicate        bool
	CurrentHandler     string
	ParentNo           string
	DiffInfo           string
}) error {
	records := []struct {
		Action       string
		FromStatus   models.ComplaintStatus
		ToStatus     models.ComplaintStatus
		Operator     string
		OperatorRole string
		Remark       string
	}{
		{"导入创建", "", c.Status, "张敏", "window_clerk", "通过批次" + c.BatchNo + "批量导入"},
	}

	switch c.Status {
	case models.StatusProcessing:
		records = append(records, struct {
			Action       string
			FromStatus   models.ComplaintStatus
			ToStatus     models.ComplaintStatus
			Operator     string
			OperatorRole string
			Remark       string
		}{"受理确认", models.StatusPendingConfirm, models.StatusProcessing, "张敏", "window_clerk", "材料齐全，转交审批科员办理"})
	case models.StatusTransferred:
		records = append(records,
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"受理确认", models.StatusPendingConfirm, models.StatusProcessing, "张敏", "window_clerk", "材料核验通过"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"科室转办", models.StatusProcessing, models.StatusTransferred, "李刚", "approval_clerk", "转至车驾管科处理，建议增设自助体检设备"},
		)
	case models.StatusReplied:
		records = append(records,
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"受理确认", models.StatusPendingConfirm, models.StatusProcessing, "张敏", "window_clerk", "材料齐全"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"转办办理", models.StatusProcessing, models.StatusTransferred, "李刚", "approval_clerk", "教育局办公室承办"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"回复销项", models.StatusTransferred, models.StatusReplied, "李刚", "approval_clerk", "教育局反馈增设周末专场方案"},
		)
	case models.StatusClosed:
		records = append(records,
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"受理确认", models.StatusPendingConfirm, models.StatusProcessing, "张敏", "window_clerk", "已核验身份信息"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"转办办理", models.StatusProcessing, models.StatusTransferred, "李刚", "approval_clerk", "税务局征收管理科处理"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"回复办理", models.StatusTransferred, models.StatusReplied, "李刚", "approval_clerk", "已设置UKey专窗，问题解决"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"审核收口", models.StatusReplied, models.StatusClosed, "王建国", "hall_leader", "投诉人满意，办结销项"},
		)
	case models.StatusRechecked:
		records = append(records,
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"受理确认", models.StatusPendingConfirm, models.StatusProcessing, "张敏", "window_clerk", "材料齐全，已超期5天"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"异常登记", models.StatusProcessing, models.StatusException, "李刚", "approval_clerk", "办理逾期，超国家规定时限"},
			struct {
				Action       string
				FromStatus   models.ComplaintStatus
				ToStatus     models.ComplaintStatus
				Operator     string
				OperatorRole string
				Remark       string
			}{"复查通过", models.StatusException, models.StatusRechecked, "王建国", "hall_leader", "逾期原因查明为跨省数据接口延迟，已协调省厅加急处理"},
		)
	}

	for _, r := range records {
		_, err := DB.Exec(`
			INSERT INTO process_records (complaint_id, business_line, action, from_status, to_status, operator, operator_role, remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, complaintID, c.BusinessLine, r.Action, r.FromStatus, r.ToStatus, r.Operator, r.OperatorRole, r.Remark)
		if err != nil {
			return err
		}
	}
	return nil
}

func seedAuditRemarks(complaintID int64, c struct {
	ComplaintNo        string
	Title              string
	Content            string
	BusinessLine       models.BusinessLine
	Status             models.ComplaintStatus
	ComplainantName    string
	ComplainantPhone   string
	ComplainantAddress string
	Source             string
	BatchNo            string
	Department         string
	Assignee           string
	Deadline           time.Time
	IsOverdue          bool
	IsDuplicate        bool
	CurrentHandler     string
	ParentNo           string
	DiffInfo           string
}) error {
	remarks := []struct {
		AuditStatus  models.ComplaintStatus
		AuditContent string
		Auditor      string
		AuditorRole  string
		IsKeyTrack   bool
	}{}

	switch c.Status {
	case models.StatusPendingConfirm:
		remarks = append(remarks, struct {
			AuditStatus  models.ComplaintStatus
			AuditContent string
			Auditor      string
			AuditorRole  string
			IsKeyTrack   bool
		}{models.StatusPendingConfirm, "投诉单已入库，待窗口受理员核验投诉人身份、联系电话和诉求真实性", "张敏", "window_clerk", false})
	case models.StatusException:
		if c.IsDuplicate {
			remarks = append(remarks, struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusException, "异常类型：重复投诉。系统检测到与投诉单ZW-2026-0615-001为同一投诉人、同一事项，本单标题和正文存在差异，需人工判定是否合并处理。", "李刚", "approval_clerk", true})
		} else if c.ComplaintNo == "ZW-2026-0615-005" {
			remarks = append(remarks, struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusException, "异常类型：缺证据。投诉人称公章刻制多收费，但未提供缴费凭证、发票、公章实物照片等证据材料，需补齐。", "张敏", "window_clerk", true})
		} else if c.ComplaintNo == "ZW-2026-0615-012" {
			remarks = append(remarks, struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusException, "异常类型：退回补正。窗口退回原因'经营场所证明'不充分，投诉人认为房产证复印件已满足要求，存在判定争议。", "李刚", "approval_clerk", true})
		} else if c.IsOverdue {
			remarks = append(remarks, struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusException, "异常类型：逾期+状态冲突。系统登记状态为'待确认'但导入已超过3天未处理，超承诺办理时限，与'窗口3个工作日内受理'的规定冲突。", "李刚", "approval_clerk", true})
		}
	case models.StatusRechecked:
		remarks = append(remarks,
			struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusException, "初审登记：办理逾期超30天，社保跨省转移数据接口存在延迟，纳入重点督办台账。", "李刚", "approval_clerk", true},
			struct {
				AuditStatus  models.ComplaintStatus
				AuditContent string
				Auditor      string
				AuditorRole  string
				IsKeyTrack   bool
			}{models.StatusRechecked, "复查结论：省厅社保系统跨省转移接口升级导致延迟，已联系投诉人说明情况并加急处理，预计3个工作日内办结。复查人：王建国", "王建国", "hall_leader", true},
		)
	}

	for _, r := range remarks {
		var ktInt int
		if r.IsKeyTrack {
			ktInt = 1
		}
		_, err := DB.Exec(`
			INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track)
			VALUES (?, ?, ?, ?, ?, ?)
		`, complaintID, r.AuditStatus, r.AuditContent, r.Auditor, r.AuditorRole, ktInt)
		if err != nil {
			return err
		}
	}
	return nil
}

func seedExceptionReasons(complaintID int64, c struct {
	ComplaintNo        string
	Title              string
	Content            string
	BusinessLine       models.BusinessLine
	Status             models.ComplaintStatus
	ComplainantName    string
	ComplainantPhone   string
	ComplainantAddress string
	Source             string
	BatchNo            string
	Department         string
	Assignee           string
	Deadline           time.Time
	IsOverdue          bool
	IsDuplicate        bool
	CurrentHandler     string
	ParentNo           string
	DiffInfo           string
}) error {
	if c.Status != models.StatusException && c.Status != models.StatusRechecked {
		return nil
	}

	var exceptions []struct {
		ExType      models.ExceptionType
		Description string
		DetectedBy  string
		IsResolved  bool
		ResNote     string
		ResBy       string
	}

	switch c.ComplaintNo {
	case "ZW-2026-0615-002":
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionOverdue, "办理超期1天，承诺5个工作日内确认，至今仍处于'异常'状态未推进，且系统登记状态为异常但业务线仍停留在群众投诉受理环节，存在状态不一致。", "李刚", false, "", ""})
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionStatusConflict, "系统状态为'异常'但批次台账显示'已导入待处理'，线下登记与线上状态不一致，窗口受理员未确认，审批科员未接手，存在空窗。", "李刚", false, "", ""})
	case "ZW-2026-0615-005":
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionMissingEvidence, "缺少证据材料：1.公章刻制缴费凭证（银行流水/收据）；2.发票扫描件；3.已刻制公章实物照片；4.与印章公司沟通记录。以上4项均缺失。", "张敏", false, "", ""})
	case "ZW-2026-0615-009":
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionStatusConflict, "重复回填拦截：同一投诉人+同一事项已存在ZW-2026-0615-001，两单投诉正文存在128字差异（原单强调'材料不明确多次跑腿'，本单强调'要求加快进度'），是否合并需人工判定。", "张敏", false, "", ""})
	case "ZW-2026-0615-012":
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionReturnAmend, "退回补正争议：窗口要求补正'经营场所使用证明'，但《道路运输条例》未强制要求，仅需'经营场所证明'，房产证复印件应已满足。退回理由引用条款不明确。", "李刚", false, "", ""})
	case "ZW-2026-0615-003":
		exceptions = append(exceptions, struct {
			ExType      models.ExceptionType
			Description string
			DetectedBy  string
			IsResolved  bool
			ResNote     string
			ResBy       string
		}{models.ExceptionOverdue, "国家规定社保转移15个工作日办结，本单已超期30天，纳入重点督办。", "李刚", true, "已协调省社保厅数据专线加急，转移信息已推送至转入地，预计3日内办结。投诉人已获电话回复表示接受。", "王建国"})
	}

	for _, e := range exceptions {
		var resInt int
		if e.IsResolved {
			resInt = 1
		}
		var resAt *time.Time
		if e.IsResolved {
			t := time.Now()
			resAt = &t
		}
		_, err := DB.Exec(`
			INSERT INTO exception_reasons (complaint_id, exception_type, description, detected_by, is_resolved, resolution_note, resolved_by, resolved_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, complaintID, e.ExType, e.Description, e.DetectedBy, resInt, e.ResNote, e.ResBy, resAt)
		if err != nil {
			return err
		}
	}
	return nil
}

func seedAttachments(complaintID int64, c struct {
	ComplaintNo        string
	Title              string
	Content            string
	BusinessLine       models.BusinessLine
	Status             models.ComplaintStatus
	ComplainantName    string
	ComplainantPhone   string
	ComplainantAddress string
	Source             string
	BatchNo            string
	Department         string
	Assignee           string
	Deadline           time.Time
	IsOverdue          bool
	IsDuplicate        bool
	CurrentHandler     string
	ParentNo           string
	DiffInfo           string
}) error {
	attachments := []struct {
		FileName   string
		FileType   string
		FileSize   int64
		UploadedBy string
	}{}

	switch c.ComplaintNo {
	case "ZW-2026-0615-001":
		attachments = append(attachments,
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"身份证正反面.jpg", "image/jpeg", 2456789, "张敏"},
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"购房合同扫描件.pdf", "application/pdf", 5678901, "张敏"},
		)
	case "ZW-2026-0615-003":
		attachments = append(attachments,
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"社保缴费凭证.jpg", "image/jpeg", 1876543, "张敏"},
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"社保转移申请表.pdf", "application/pdf", 345678, "李刚"},
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"省厅协调会议纪要.pdf", "application/pdf", 4567890, "王建国"},
		)
	case "ZW-2026-0615-010":
		attachments = append(attachments,
			struct {
				FileName   string
				FileType   string
				FileSize   int64
				UploadedBy string
			}{"UKey领取签收单.jpg", "image/jpeg", 2134567, "李刚"},
		)
	}

	for _, a := range attachments {
		_, err := DB.Exec(`
			INSERT INTO attachments (complaint_id, file_name, file_type, file_size, uploaded_by)
			VALUES (?, ?, ?, ?, ?)
		`, complaintID, a.FileName, a.FileType, a.FileSize, a.UploadedBy)
		if err != nil {
			return err
		}
	}
	return nil
}

func Authenticate(username, password string) (*models.User, error) {
	var user models.User
	var hashedPwd string
	err := DB.QueryRow(
		"SELECT id, username, password, real_name, role, role_name, created_at FROM users WHERE username = ?",
		username,
	).Scan(&user.ID, &user.Username, &hashedPwd, &user.RealName, &user.Role, &user.RoleName, &user.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, errors.New("用户名或密码错误")
		}
		return nil, err
	}
	if !verifyPassword(password, hashedPwd) {
		return nil, errors.New("用户名或密码错误")
	}
	return &user, nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
