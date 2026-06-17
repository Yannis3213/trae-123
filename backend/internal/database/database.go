package database

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

var DB *sql.DB

func InitDB() error {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/pr_team.db"
	}

	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("创建数据目录失败: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite", dbPath+"?_journal_mode=WAL&_foreign_keys=on")
	if err != nil {
		return fmt.Errorf("打开数据库失败: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("连接数据库失败: %w", err)
	}

	if err = createTables(); err != nil {
		return fmt.Errorf("创建表失败: %w", err)
	}

	if err = seedInitialData(); err != nil {
		return fmt.Errorf("初始化数据失败: %w", err)
	}

	log.Println("SQLite 数据库初始化成功")
	return nil
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			real_name TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('registrar','auditor','reviewer')),
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS sentiment_clues (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			clue_no TEXT UNIQUE NOT NULL,
			title TEXT NOT NULL,
			source_platform TEXT NOT NULL,
			source_url TEXT,
			summary TEXT NOT NULL,
			clue_status TEXT NOT NULL DEFAULT 'pending' CHECK(clue_status IN ('pending','assessing','transferred','closed')),
			reported_by INTEGER REFERENCES users(id),
			reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS risk_judgments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			judgment_no TEXT UNIQUE NOT NULL,
			clue_id INTEGER REFERENCES sentiment_clues(id),
			risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
			involved_department TEXT,
			impact_scope TEXT NOT NULL,
			judgment_opinion TEXT NOT NULL,
			judgment_status TEXT NOT NULL DEFAULT 'pending' CHECK(judgment_status IN ('pending','confirmed','rejected','escalated')),
			judged_by INTEGER REFERENCES users(id),
			judged_at DATETIME,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS disposal_forms (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_no TEXT UNIQUE NOT NULL,
			clue_id INTEGER REFERENCES sentiment_clues(id),
			judgment_id INTEGER REFERENCES risk_judgments(id),
			title TEXT NOT NULL,
			risk_level TEXT NOT NULL CHECK(risk_level IN ('low','medium','high','critical')),
			responsible_person TEXT NOT NULL,
			deadline DATETIME NOT NULL,
			disposal_status TEXT NOT NULL DEFAULT 'draft' CHECK(disposal_status IN ('draft','submitted','processing','supplementing','completed','archived','abnormal')),
			disposal_plan TEXT NOT NULL,
			disposal_result TEXT,
			evidence_links TEXT,
			abnormal_reason TEXT,
			is_month_end_queue INTEGER DEFAULT 0,
			registered_by INTEGER REFERENCES users(id),
			registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			processed_by INTEGER REFERENCES users(id),
			processed_at DATETIME,
			reviewed_by INTEGER REFERENCES users(id),
			reviewed_at DATETIME,
			archived_at DATETIME,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL REFERENCES disposal_forms(id),
			related_type TEXT NOT NULL DEFAULT 'form' CHECK(related_type IN ('clue','judgment','form','processing')),
			related_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_path TEXT NOT NULL,
			file_size INTEGER DEFAULT 0,
			file_type TEXT,
			uploaded_by INTEGER REFERENCES users(id),
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS processing_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL REFERENCES disposal_forms(id),
			action TEXT NOT NULL,
			action_detail TEXT,
			processed_by INTEGER REFERENCES users(id),
			processed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			from_status TEXT,
			to_status TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS audit_trails (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL REFERENCES disposal_forms(id),
			related_type TEXT NOT NULL DEFAULT 'form' CHECK(related_type IN ('clue','judgment','form')),
			related_id INTEGER NOT NULL,
			operation TEXT NOT NULL,
			old_value TEXT,
			new_value TEXT,
			status_from TEXT,
			status_to TEXT,
			operator_id INTEGER REFERENCES users(id),
			operator_name TEXT,
			operator_role TEXT,
			remark TEXT,
			source_page TEXT DEFAULT 'list',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS abnormal_reasons (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL REFERENCES disposal_forms(id),
			reason_type TEXT NOT NULL CHECK(reason_type IN ('timeout','data_incomplete','policy_change','other')),
			reason_detail TEXT NOT NULL,
			reported_by INTEGER REFERENCES users(id),
			reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			resolution TEXT,
			resolved_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS audit_remarks (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL REFERENCES disposal_forms(id),
			remark TEXT NOT NULL,
			remarked_by INTEGER REFERENCES users(id),
			remarked_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE INDEX IF NOT EXISTS idx_clues_status ON sentiment_clues(clue_status)`,
		`CREATE INDEX IF NOT EXISTS idx_judgments_level ON risk_judgments(risk_level)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_status ON disposal_forms(disposal_status)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_risk ON disposal_forms(risk_level)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_deadline ON disposal_forms(deadline)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_person ON disposal_forms(responsible_person)`,
		`CREATE INDEX IF NOT EXISTS idx_trails_form ON audit_trails(form_id)`,
		`CREATE INDEX IF NOT EXISTS idx_records_form ON processing_records(form_id)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			return fmt.Errorf("执行SQL失败: %s, 错误: %w", stmt, err)
		}
	}

	return nil
}

func seedInitialData() error {
	var count int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		return nil
	}

	users := []struct {
		username string
		password string
		realName string
		role     string
	}{
		{"registrar01", "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy", "张明-登记员", "registrar"},
		{"auditor01", "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy", "李华-审核主管", "auditor"},
		{"reviewer01", "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy", "王芳-复核负责人", "reviewer"},
	}

	for _, u := range users {
		_, err := DB.Exec(
			"INSERT INTO users (username, password_hash, real_name, role) VALUES (?, ?, ?, ?)",
			u.username, u.password, u.realName, u.role,
		)
		if err != nil {
			return err
		}
	}

	seedDemoClues()
	return nil
}

func seedDemoClues() error {
	clues := []struct {
		clueNo   string
		title    string
		platform string
		url      string
		summary  string
		status   string
	}{
		{"CL-2025-06-001", "某社交平台用户投诉产品质量问题", "微博", "https://weibo.com/demo/1", "多名用户反映购买的产品存在质量缺陷，已开始扩散讨论", "transferred"},
		{"CL-2025-06-002", "行业媒体发布竞品对比文章", "行业媒体", "https://media.example.com/2", "文章中对我司产品存在不实描述", "assessing"},
		{"CL-2025-06-003", "内部员工在论坛讨论公司制度", "内部论坛", "", "疑似员工匿名讨论薪酬制度问题", "pending"},
		{"CL-2025-06-004", "短视频平台出现负面测评视频", "抖音", "https://douyin.com/demo/4", "测评视频播放量已超10万，评论区负面情绪明显", "transferred"},
		{"CL-2025-06-005", "某电商平台出现批量差评", "淘宝", "https://taobao.com/demo/5", "3天内新增200+差评，集中反映物流破损问题", "transferred"},
		{"CL-2025-06-006", "合作方在公开场合发表不当言论", "线下发布会", "", "合作方高管在发布会上提及我司信息与事实不符", "transferred"},
	}

	disposalCases := []struct {
		clueIdx        int
		judgeIdx       int
		formNo         string
		riskLevel      string
		respPerson     string
		status         string
		deadlineOffset string
		processedBy    int
		abnormalReason string
		disposalPlan   string
		disposalResult string
		evidenceLinks  string
		isMonthEnd     int
	}{
		{0, 0, "DF-2025-06-001", "high", "张明", "submitted", "+3 days", 0, "",
			"1.联系发帖人核实；2.准备官方回应；3.协调法务评估", "", "", 1},
		{3, 1, "DF-2025-06-002", "medium", "李华", "processing", "+2 days", 2, "",
			"1.联系视频博主沟通；2.准备澄清声明；3.监测评论", "", "", 1},
		{4, 2, "DF-2025-06-003", "critical", "王芳", "supplementing", "-1 days", 2, "材料不完整，缺少物流凭证",
			"1.联系物流商调取凭证；2.逐个回复受影响用户；3.公开致歉声明", "", "", 1},
		{4, 3, "DF-2025-06-004", "high", "张明", "completed", "-3 days", 2, "",
			"1.联系物流商；2.补偿受影响用户；3.发布处理公告",
			"已联系物流商，对受影响用户给予50元优惠券补偿，物流商公开致歉",
			"https://example.com/statement/4", 1},
		{5, 4, "DF-2025-06-005", "high", "李华", "abnormal", "+5 days", 2, "合作方拒绝沟通",
			"1.联系合作方法务；2.准备律师函；3.发布独立声明",
			"", "", 1},
		{1, 5, "DF-2025-06-006", "medium", "王芳", "completed", "-7 days", 2, "",
			"1.联系媒体编辑部；2.提供事实数据；3.要求更正",
			"媒体已发布更正声明并置顶，不实信息已撤除",
			"https://example.com/statement/6", 1},
		{2, 6, "DF-2025-06-007", "low", "张明", "draft", "+14 days", 0, "",
			"1.核实发帖人身份；2.沟通了解详情；3.内部调查", "", "", 0},
	}

	_ = judgmentNo
	for _, c := range clues {
		r, err := DB.Exec(
			"INSERT INTO sentiment_clues (clue_no, title, source_platform, source_url, summary, clue_status, reported_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
			c.clueNo, c.title, c.platform, c.url, c.summary, c.status, 1,
		)
		if err != nil {
			return err
		}
		clueID, _ := r.LastInsertId()
		_ = clueID
	}

	for idx, dc := range disposalCases {
		clueID := dc.clueIdx + 1
		judgmentNo := fmt.Sprintf("RJ-2025-06-%03d", dc.judgeIdx+1)
		_, err := DB.Exec(
			"INSERT INTO risk_judgments (judgment_no, clue_id, risk_level, involved_department, impact_scope, judgment_opinion, judgment_status, judged_by, judged_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-2 days'))",
			judgmentNo, clueID, dc.riskLevel,
			[]string{"公关传播部", "客服中心", "法务部"}[dc.judgeIdx%3],
			"涉及用户数约"+fmt.Sprintf("%d", 1000*(dc.judgeIdx+1))+"人",
			getJudgmentOpinion(dc.riskLevel), "confirmed", 2,
		)
		if err != nil {
			return err
		}
		judgmentID, _ := DB.Exec("SELECT last_insert_rowid()")
		_ = judgmentID

		var jid int64
		DB.QueryRow("SELECT last_insert_rowid()").Scan(&jid)

		_, err = DB.Exec(
			`INSERT INTO disposal_forms (form_no, clue_id, judgment_id, title, risk_level, responsible_person, deadline,
				disposal_status, disposal_plan, disposal_result, evidence_links, abnormal_reason,
				registered_by, processed_by, is_month_end_queue, registered_at, processed_at, reviewed_at, archived_at)
			 VALUES (?, ?, ?, ?, ?, ?, datetime('now',?), ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-5 days'),
				CASE WHEN ? > 0 THEN datetime('now','-3 days') ELSE NULL END,
				CASE WHEN ? = 'completed' THEN datetime('now','-1 day') ELSE NULL END,
				CASE WHEN ? = 'archived' THEN datetime('now','-1 hour') ELSE NULL END)`,
			dc.formNo, clueID, jid,
			clues[dc.clueIdx].title, dc.riskLevel, dc.respPerson, dc.deadlineOffset,
			dc.status, dc.disposalPlan, dc.disposalResult, dc.evidenceLinks, dc.abnormalReason,
			1, dc.processedBy, dc.isMonthEnd,
			dc.processedBy, dc.status, dc.status,
		)
		if err != nil {
			return err
		}

		var formID int64
		DB.QueryRow("SELECT last_insert_rowid()").Scan(&formID)

		if dc.status != "draft" {
			seedDisposalHistory(formID, dc.status, dc.respPerson, dc.disposalResult, dc.abnormalReason, dc.riskLevel, idx)
		}
	}

	return nil
}

var judgmentNo = ""

func getJudgmentOpinion(level string) string {
	switch level {
	case "critical":
		return "该事件性质严重，影响范围大，建议启动一级响应机制，成立专项处置小组，24小时内必须给出初步回应"
	case "high":
		return "风险等级较高，建议立即启动处置流程，由专人负责跟进，每日通报进度，同时密切监测舆情走向"
	case "medium":
		return "存在一定舆情风险，建议纳入本周重点关注，与涉事部门沟通协调，3个工作日内给出处理方案"
	default:
		return "风险较低，可按常规流程处理，持续观察事态发展，如有升级迹象及时响应"
	}
}

func seedDisposalHistory(formID int64, finalStatus, respPerson, result, abnormalReason, riskLevel string, idx int) {
	actions := map[string][]string{
		"draft":         {"创建处置单"},
		"submitted":     {"提交处置单"},
		"processing":    {"开始办理"},
		"supplementing": {"退回补正"},
		"completed":     {"完成办理"},
		"abnormal":      {"标记异常"},
		"archived":      {"复核归档"},
	}

	seq := []string{"draft", "submitted"}
	if finalStatus == "processing" || finalStatus == "completed" || finalStatus == "archived" || finalStatus == "supplementing" || finalStatus == "abnormal" {
		seq = append(seq, "processing")
	}
	if finalStatus == "supplementing" {
		seq = append(seq, "supplementing")
	}
	if finalStatus == "completed" || finalStatus == "archived" {
		seq = append(seq, "completed")
	}
	if finalStatus == "archived" {
		seq = append(seq, "archived")
	}
	if finalStatus == "abnormal" {
		seq = []string{"draft", "submitted", "processing", "abnormal"}
	}

	for i := 1; i < len(seq); i++ {
		from := seq[i-1]
		to := seq[i]
		action := actions[to][0]
		operatorID := 1
		operatorName := "张明-登记员"
		operatorRole := "registrar"
		sourcePage := "list"

		// 根据处置单索引设置不同来源页面，增加多样性
		sourcePages := [][]string{
			{"list", "month_end_queue", "detail", "month_end_queue", "list"},            // idx 0
			{"list", "month_end_queue", "detail", "month_end_queue", "list"},            // idx 1
			{"month_end_queue", "list", "month_end_queue", "detail", "month_end_queue"}, // idx 2
			{"detail", "month_end_queue", "list", "month_end_queue", "detail"},          // idx 3
			{"list", "month_end_queue", "month_end_queue", "detail", "list"},            // idx 4
			{"month_end_queue", "list", "detail", "month_end_queue", "month_end_queue"}, // idx 5
			{"list", "detail", "month_end_queue", "list", "detail"},                     // idx 6
		}
		sourceIdx := i - 1
		if idx < len(sourcePages) && sourceIdx < len(sourcePages[idx]) {
			sourcePage = sourcePages[idx][sourceIdx]
		}

		switch to {
		case "submitted":
			operatorID = 1
			operatorName = "张明-登记员"
			operatorRole = "registrar"
			// sourcePage already set above
		case "processing":
			operatorID = 2
			operatorName = "李华-审核主管"
			operatorRole = "auditor"
			// sourcePage already set above
		case "supplementing":
			operatorID = 2
			operatorName = "李华-审核主管"
			operatorRole = "auditor"
			// sourcePage already set above
		case "completed":
			operatorID = 2
			operatorName = "李华-审核主管"
			operatorRole = "auditor"
			// sourcePage already set above
		case "archived":
			operatorID = 3
			operatorName = "王芳-复核负责人"
			operatorRole = "reviewer"
			// sourcePage already set above
		case "abnormal":
			operatorID = 2
			operatorName = "李华-审核主管"
			operatorRole = "auditor"
			// sourcePage already set above
		}

		DB.Exec(`INSERT INTO audit_trails
			(form_id, related_type, related_id, operation, status_from, status_to, operator_id, operator_name, operator_role, remark, source_page, created_at)
			VALUES (?, 'form', ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now',?))`,
			formID, formID, action, from, to, operatorID, operatorName, operatorRole,
			getRemarkForAction(to, result, abnormalReason, riskLevel), sourcePage,
			fmt.Sprintf("-%d hours", (len(seq)-i)*8),
		)

		DB.Exec(`INSERT INTO processing_records
			(form_id, action, action_detail, processed_by, from_status, to_status, processed_at)
			VALUES (?, ?, ?, ?, ?, ?, datetime('now',?))`,
			formID, action, getRemarkForAction(to, result, abnormalReason, riskLevel),
			operatorID, from, to, fmt.Sprintf("-%d hours", (len(seq)-i)*8+1),
		)
	}

	if finalStatus == "abnormal" {
		DB.Exec(`INSERT INTO abnormal_reasons (form_id, reason_type, reason_detail, reported_by, reported_at)
			VALUES (?, 'other', ?, 2, datetime('now','-6 hours'))`,
			formID, abnormalReason,
		)
	}

	if finalStatus == "submitted" {
		DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by, remarked_at)
			VALUES (?, ?, 1, datetime('now','-2 hours'))`,
			formID, "已提交审核，包含完整的风险评估和处置方案，请审核主管尽快处理",
		)
	}

	if finalStatus == "processing" {
		DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by, remarked_at)
			VALUES (?, ?, 2, datetime('now','-3 hours'))`,
			formID, "审核主管已受理，正在按流程开展处置工作，预计2个工作日内完成",
		)
	}

	if finalStatus == "completed" || finalStatus == "archived" {
		DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by, remarked_at)
			VALUES (?, ?, 2, datetime('now','-4 hours'))`,
			formID, "办理过程规范，证据链完整，建议复核归档",
		)
	}

	if finalStatus == "supplementing" {
		DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by, remarked_at)
			VALUES (?, ?, 2, datetime('now','-2 hours'))`,
			formID, "请补充物流破损凭证和用户沟通记录截图，补齐后重新提交",
		)
	}

	// 每个表单加2个演示附件
	DB.Exec(`INSERT INTO attachments (form_id, related_type, related_id, file_name, file_path, file_size, file_type, uploaded_by, created_at)
		VALUES (?, 'form', ?, '舆情处置方案.pdf', '/uploads/disposal-plan-1.pdf', 2048000, 'application/pdf', 1, datetime('now','-3 days'))`,
		formID, formID)
	DB.Exec(`INSERT INTO attachments (form_id, related_type, related_id, file_name, file_path, file_size, file_type, uploaded_by, created_at)
		VALUES (?, 'form', ?, '沟通记录截图.png', '/uploads/chat-1.png', 1536000, 'image/png', 2, datetime('now','-2 days'))`,
		formID, formID)

	if finalStatus == "completed" || finalStatus == "archived" {
		DB.Exec(`INSERT INTO attachments (form_id, related_type, related_id, file_name, file_path, file_size, file_type, uploaded_by, created_at)
			VALUES (?, 'form', ?, '处置结果报告.docx', '/uploads/report-1.docx', 819200, 'application/docx', 2, datetime('now','-1 day'))`,
			formID, formID)
	}
}

func getRemarkForAction(status, result, abnormalReason, riskLevel string) string {
	switch status {
	case "submitted":
		return "已按要求填写完整信息，包含风险评估和处置计划，请审核"
	case "processing":
		return "已收到，开始办理。将按预警等级" + riskLevel + "级响应"
	case "supplementing":
		return "材料不完整：" + abnormalReason + "，请在3个工作日内补齐"
	case "completed":
		return "已完成处置，结果：" + result
	case "archived":
		return "复核通过，同意归档。此次处置流程规范，可作为后续案例参考"
	case "abnormal":
		return "因「" + abnormalReason + "」标记为异常，已同步至相关部门跟进"
	default:
		return ""
	}
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
