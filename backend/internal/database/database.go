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
	}

	for i, c := range clues {
		r, err := DB.Exec(
			"INSERT INTO sentiment_clues (clue_no, title, source_platform, source_url, summary, clue_status, reported_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
			c.clueNo, c.title, c.platform, c.url, c.summary, c.status, 1,
		)
		if err != nil {
			return err
		}
		clueID, _ := r.LastInsertId()

		if i == 0 || i == 3 {
			levels := []string{"high", "medium"}
			for j := 0; j < 1; j++ {
				judgmentNo := fmt.Sprintf("RJ-2025-06-%03d", i+1)
				_, err := DB.Exec(
					"INSERT INTO risk_judgments (judgment_no, clue_id, risk_level, involved_department, impact_scope, judgment_opinion, judgment_status, judged_by, judged_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
					judgmentNo, clueID, levels[j], "公关传播部", "已覆盖5个主流社交平台，影响用户约50万", "建议立即启动处置流程，同时监测后续传播", "confirmed", 2,
				)
				if err != nil {
					return err
				}

				disposalNo := fmt.Sprintf("DF-2025-06-%03d", i+1)
				_, err = DB.Exec(
					`INSERT INTO disposal_forms (form_no, clue_id, judgment_id, title, risk_level, responsible_person, deadline, disposal_status, disposal_plan, registered_by, is_month_end_queue)
					 VALUES (?, ?, (SELECT last_insert_rowid()), ?, ?, ?, datetime('now','+7 days'), ?, ?, ?, 1)`,
					disposalNo, clueID, c.title, levels[j],
					[]string{"张明", "李华"}[i%2], "submitted",
					"1.联系发帖人核实情况；2.准备官方回应；3.协调法务评估；4.监测舆情变化", 1,
				)
				if err != nil {
					return err
				}
			}
		}
	}

	return nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
