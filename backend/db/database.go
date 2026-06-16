package db

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite"
)

var DB *sql.DB

func InitDB() error {
	dbPath := filepath.Join(".", "coldchain.db")

	var err error
	DB, err = sql.Open("sqlite", dbPath+"?_foreign_keys=on&_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return fmt.Errorf("open db: %w", err)
	}

	DB.SetMaxOpenConns(5)
	DB.SetMaxIdleConns(2)
	DB.SetConnMaxLifetime(5 * time.Minute)

	if err = createTables(); err != nil {
		return fmt.Errorf("create tables: %w", err)
	}

	if err = seedDemoData(); err != nil {
		return fmt.Errorf("seed demo data: %w", err)
	}

	log.Printf("SQLite initialized at %s", dbPath)
	return nil
}

func createTables() error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('store_clerk','pharmacist','regional_manager','inspector')),
			name TEXT NOT NULL,
			store TEXT,
			region TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS coldchain_forms (
			id TEXT PRIMARY KEY,
			batch_no TEXT,
			form_no TEXT UNIQUE NOT NULL,
			store TEXT NOT NULL,
			inspection_date TEXT NOT NULL,
			drug_name TEXT NOT NULL,
			drug_batch TEXT NOT NULL,
			temperature REAL NOT NULL,
			humidity REAL,
			status TEXT NOT NULL DEFAULT '待提交' CHECK(status IN ('待提交','已退回','重新提交','已办理','已复核','已归档')),
			current_handler TEXT NOT NULL,
			next_handler TEXT,
			is_overdue INTEGER DEFAULT 0,
			is_abnormal INTEGER DEFAULT 0,
			abnormal_reason TEXT,
			exception_note TEXT,
			import_batch_id TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			deadline_at TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT NOT NULL,
			file_path TEXT NOT NULL,
			category TEXT NOT NULL CHECK(category IN ('temperature_record','drug_record','disposal_record','other')),
			uploaded_by TEXT NOT NULL,
			uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES coldchain_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS process_records (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			action TEXT NOT NULL CHECK(action IN ('提交','退回补正','补正','办理','复核','归档','导入')),
			from_status TEXT NOT NULL,
			to_status TEXT NOT NULL,
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			remark TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES coldchain_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS audit_notes (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			note TEXT NOT NULL,
			author TEXT NOT NULL,
			author_role TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES coldchain_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS exception_reasons (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			reason_type TEXT NOT NULL CHECK(reason_type IN ('材料','权限','时限','状态')),
			description TEXT NOT NULL,
			reported_by TEXT NOT NULL,
			resolved INTEGER DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES coldchain_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS import_batches (
			id TEXT PRIMARY KEY,
			file_name TEXT NOT NULL,
			total_count INTEGER DEFAULT 0,
			success_count INTEGER DEFAULT 0,
			fail_count INTEGER DEFAULT 0,
			imported_by TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS import_errors (
			id TEXT PRIMARY KEY,
			batch_id TEXT NOT NULL,
			row_no INTEGER,
			form_no TEXT,
			error_reason TEXT NOT NULL,
			FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_status ON coldchain_forms(status)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_store ON coldchain_forms(store)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_handler ON coldchain_forms(current_handler)`,
		`CREATE INDEX IF NOT EXISTS idx_forms_batch ON coldchain_forms(import_batch_id)`,
	}

	for _, s := range stmts {
		if _, err := DB.Exec(s); err != nil {
			return fmt.Errorf("exec %s: %w", s[:40], err)
		}
	}
	return nil
}

func seedDemoData() error {
	var cnt int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&cnt)
	if cnt > 0 {
		return nil
	}

	users := []struct {
		id, user, pass, role, name, store, region string
	}{
		{"u1", "clerk01", "123456", "store_clerk", "张店员", "朝阳大药房", "华北区"},
		{"u2", "clerk02", "123456", "store_clerk", "李店员", "海淀药房", "华北区"},
		{"u3", "pharma01", "123456", "pharmacist", "王药师", "朝阳大药房", "华北区"},
		{"u4", "pharma02", "123456", "pharmacist", "赵药师", "海淀药房", "华北区"},
		{"u5", "manager01", "123456", "regional_manager", "孙经理", "", "华北区"},
		{"u6", "inspector01", "123456", "inspector", "周巡检", "", "华北区"},
	}

	for _, u := range users {
		_, err := DB.Exec(`INSERT INTO users(id,username,password,role,name,store,region) VALUES(?,?,?,?,?,?,?)`,
			u.id, u.user, u.pass, u.role, u.name, u.store, u.region)
		if err != nil {
			return err
		}
	}

	forms := []struct {
		id, formNo, store, date, drug, drugBatch, status, handler, nextHandler string
		temp, humid                                                           float64
		overdue, abnormal                                                     int
		abnormalReason, exceptionNote                                         string
	}{
		{"f1", "CC20260616001", "朝阳大药房", "2026-06-16", "胰岛素注射液", "B20260501", "待提交", "clerk01", "pharma01", 2.5, 45.0, 0, 0, "", ""},
		{"f2", "CC20260616002", "朝阳大药房", "2026-06-15", "重组人干扰素", "B20260415", "已退回", "clerk01", "pharma01", 8.5, 60.0, 0, 1, "温度超标，当日3次读数≥8℃", "温控记录缺失2小时数据"},
		{"f3", "CC20260616003", "海淀药房", "2026-06-10", "人血白蛋白", "B20260301", "重新提交", "clerk02", "pharma02", 3.0, 50.0, 1, 0, "", "办理逾期，已超期限3天"},
		{"f4", "CC20260616004", "朝阳大药房", "2026-06-16", "双歧杆菌三联", "B20260601", "待提交", "clerk01", "pharma01", 4.0, 55.0, 0, 0, "", ""},
		{"f5", "CC20260616005", "海淀药房", "2026-06-14", "肝素钠注射液", "B20260510", "已办理", "pharma02", "manager01", 2.8, 48.0, 0, 0, "", ""},
	}
	for _, f := range forms {
		deadline := "2026-06-20"
		if f.status == "重新提交" {
			deadline = "2026-06-13"
		}
		_, err := DB.Exec(`INSERT INTO coldchain_forms(id,form_no,store,inspection_date,drug_name,drug_batch,temperature,humidity,status,current_handler,next_handler,is_overdue,is_abnormal,abnormal_reason,exception_note,deadline_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			f.id, f.formNo, f.store, f.date, f.drug, f.drugBatch, f.temp, f.humid, f.status, f.handler, f.nextHandler, f.overdue, f.abnormal, f.abnormalReason, f.exceptionNote, deadline)
		if err != nil {
			return err
		}
	}

	records := []struct {
		id, formID, action, from, to, op, opRole, remark string
	}{
		{"p1", "f1", "提交", "", "待提交", "clerk01", "store_clerk", "首次提交巡检单"},
		{"p2", "f2", "提交", "", "待提交", "clerk01", "store_clerk", ""},
		{"p3", "f2", "退回补正", "待提交", "已退回", "pharma01", "pharmacist", "温控记录不全，且药品温度超标"},
		{"p4", "f3", "提交", "", "待提交", "clerk02", "store_clerk", ""},
		{"p5", "f3", "退回补正", "待提交", "已退回", "pharma02", "pharmacist", "缺少异常处置记录"},
		{"p6", "f3", "补正", "已退回", "重新提交", "clerk02", "store_clerk", "补充处置记录后重新提交，但已逾期"},
		{"p7", "f5", "提交", "", "待提交", "clerk02", "store_clerk", ""},
		{"p8", "f5", "办理", "待提交", "已办理", "pharma02", "pharmacist", "材料齐全，审核通过"},
	}
	for _, r := range records {
		_, err := DB.Exec(`INSERT INTO process_records(id,form_id,action,from_status,to_status,operator,operator_role,remark) VALUES(?,?,?,?,?,?,?,?)`,
			r.id, r.formID, r.action, r.from, r.to, r.op, r.opRole, r.remark)
		if err != nil {
			return err
		}
	}

	notes := []struct {
		id, formID, note, author, role string
	}{
		{"n1", "f2", "建议门店重新校准冷链设备温度计", "pharma01", "pharmacist"},
		{"n2", "f3", "已补齐异常处置签字单，见附件", "clerk02", "store_clerk"},
	}
	for _, n := range notes {
		_, err := DB.Exec(`INSERT INTO audit_notes(id,form_id,note,author,author_role) VALUES(?,?,?,?,?)`,
			n.id, n.formID, n.note, n.author, n.role)
		if err != nil {
			return err
		}
	}

	exceptions := []struct {
		id, formID, reasonType, desc, reporter string
		resolved                               int
	}{
		{"e1", "f2", "状态", "当前状态为已退回，需先补正再提交", "pharma01", 0},
		{"e2", "f3", "时限", "该单已超出办理期限3天", "system", 0},
		{"e3", "f2", "材料", "缺少完整的24小时温控曲线记录", "pharma01", 0},
	}
	for _, e := range exceptions {
		_, err := DB.Exec(`INSERT INTO exception_reasons(id,form_id,reason_type,description,reported_by,resolved) VALUES(?,?,?,?,?,?)`,
			e.id, e.formID, e.reasonType, e.desc, e.reporter, e.resolved)
		if err != nil {
			return err
		}
	}

	_ = os.MkdirAll("./uploads", 0755)
	attachments := []struct {
		id, formID, fname, ftype, fpath, category, uploader string
	}{
		{"a1", "f1", "温控记录_20260616.pdf", "application/pdf", "./uploads/a1.pdf", "temperature_record", "clerk01"},
		{"a2", "f1", "冷链药品台账.xlsx", "application/vnd.ms-excel", "./uploads/a2.xlsx", "drug_record", "clerk01"},
		{"a3", "f4", "温控记录_20260616.pdf", "application/pdf", "./uploads/a3.pdf", "temperature_record", "clerk01"},
		{"a4", "f5", "温控记录_20260614.pdf", "application/pdf", "./uploads/a4.pdf", "temperature_record", "clerk02"},
		{"a5", "f5", "冷链药品台账.xlsx", "application/vnd.ms-excel", "./uploads/a5.xlsx", "drug_record", "clerk02"},
		{"a6", "f3", "温控记录_20260610.pdf", "application/pdf", "./uploads/a6.pdf", "temperature_record", "clerk02"},
		{"a7", "f3", "冷链药品台账.xlsx", "application/vnd.ms-excel", "./uploads/a7.xlsx", "drug_record", "clerk02"},
	}
	for _, a := range attachments {
		_, err := DB.Exec(`INSERT INTO attachments(id,form_id,file_name,file_type,file_path,category,uploaded_by) VALUES(?,?,?,?,?,?,?)`,
			a.id, a.formID, a.fname, a.ftype, a.fpath, a.category, a.uploader)
		if err != nil {
			return err
		}
	}

	return nil
}
