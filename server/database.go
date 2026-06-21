package main

import (
	"database/sql"
	"fmt"
	"log"

	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	DB.SetMaxOpenConns(1)

	if err = migrate(); err != nil {
		return fmt.Errorf("failed to migrate: %w", err)
	}

	if err = seed(); err != nil {
		return fmt.Errorf("failed to seed: %w", err)
	}

	log.Println("Database initialized successfully")
	return nil
}

func migrate() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			password TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
			display_name TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS confirmation_forms (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_no TEXT NOT NULL UNIQUE,
			title TEXT NOT NULL,
			version INTEGER NOT NULL DEFAULT 1,
			status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_rectify','rectifying','pending_process','processing','pending_review','reviewing','archived','rejected')),
			conflict_type TEXT NOT NULL DEFAULT '' CHECK(conflict_type IN ('','version_conflict','status_conflict')),
			conflict_reason TEXT NOT NULL DEFAULT '',
			created_by TEXT NOT NULL,
			current_handler TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS form_evidence (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_path TEXT NOT NULL,
			uploaded_by TEXT NOT NULL,
			uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES confirmation_forms(id)
		)`,
		`CREATE TABLE IF NOT EXISTS audit_trails (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			form_no TEXT NOT NULL,
			action TEXT NOT NULL CHECK(action IN ('create','rectify','process','review','reject','batch_import','batch_advance')),
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			from_status TEXT NOT NULL DEFAULT '',
			to_status TEXT NOT NULL DEFAULT '',
			evidence_ids TEXT NOT NULL DEFAULT '',
			exception_reason TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (form_id) REFERENCES confirmation_forms(id)
		)`,
		`CREATE TABLE IF NOT EXISTS batch_imports (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT NOT NULL UNIQUE,
			total INTEGER NOT NULL DEFAULT 0,
			success_count INTEGER NOT NULL DEFAULT 0,
			fail_count INTEGER NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'importing' CHECK(status IN ('importing','completed')),
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS batch_import_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_id INTEGER NOT NULL,
			form_no TEXT NOT NULL,
			title TEXT NOT NULL,
			result TEXT NOT NULL CHECK(result IN ('success','fail')),
			fail_reason TEXT NOT NULL DEFAULT '' CHECK(fail_reason IN ('','missing_evidence','unauthorized','old_version','status_conflict')),
			fail_detail TEXT NOT NULL DEFAULT '',
			FOREIGN KEY (batch_id) REFERENCES batch_imports(id)
		)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			return fmt.Errorf("failed to execute migration: %w", err)
		}
	}
	return nil
}

func seed() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	log.Println("Seeding database...")

	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	passwordHash, err := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	hashStr := string(passwordHash)

	users := []User{
		{Username: "registrar", Password: hashStr, Role: "registrar", DisplayName: "发布确认登记员"},
		{Username: "supervisor", Password: hashStr, Role: "supervisor", DisplayName: "发布确认审核主管"},
		{Username: "reviewer", Password: hashStr, Role: "reviewer", DisplayName: "公关传播团队复核负责人"},
	}

	for _, u := range users {
		_, err := tx.Exec(
			"INSERT INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)",
			u.Username, u.Password, u.Role, u.DisplayName,
		)
		if err != nil {
			return fmt.Errorf("failed to seed user %s: %w", u.Username, err)
		}
	}

	forms := []ConfirmationForm{
		{FormNo: "CF-2026-001", Title: "新产品发布确认单-缺证据", Version: 1, Status: "pending_rectify", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-002", Title: "品牌活动发布确认单-越权", Version: 1, Status: "pending_process", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-003", Title: "危机公关发布确认单-旧版本", Version: 2, Status: "pending_review", ConflictType: "version_conflict", ConflictReason: "服务端版本已更新至v3", CreatedBy: "registrar", CurrentHandler: "reviewer"},
		{FormNo: "CF-2026-004", Title: "媒体沟通发布确认单-状态冲突", Version: 1, Status: "rectifying", ConflictType: "status_conflict", ConflictReason: "另一用户正在办理中", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-005", Title: "年度报告发布确认单-正常流程", Version: 1, Status: "pending_rectify", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-006", Title: "社交媒体发布确认单-办理中", Version: 1, Status: "pending_process", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-007", Title: "投资者关系发布确认单-复核中", Version: 1, Status: "pending_review", CreatedBy: "supervisor", CurrentHandler: "reviewer"},
		{FormNo: "CF-2026-008", Title: "内部公告发布确认单-已归档", Version: 1, Status: "archived", CreatedBy: "reviewer", CurrentHandler: "reviewer"},
	}

	for _, f := range forms {
		_, err := tx.Exec(
			"INSERT INTO confirmation_forms (form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			f.FormNo, f.Title, f.Version, f.Status, f.ConflictType, f.ConflictReason, f.CreatedBy, f.CurrentHandler,
		)
		if err != nil {
			return fmt.Errorf("failed to seed form %s: %w", f.FormNo, err)
		}
	}

	trails := []AuditTrail{
		{FormID: 1, FormNo: "CF-2026-001", Action: "create", Operator: "registrar", OperatorRole: "registrar", FromStatus: "", ToStatus: "draft", ExceptionReason: ""},
		{FormID: 1, FormNo: "CF-2026-001", Action: "rectify", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "pending_rectify", ExceptionReason: "缺少支撑证据文件"},
		{FormID: 5, FormNo: "CF-2026-005", Action: "create", Operator: "registrar", OperatorRole: "registrar", FromStatus: "", ToStatus: "draft", ExceptionReason: ""},
		{FormID: 5, FormNo: "CF-2026-005", Action: "rectify", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "pending_rectify", ExceptionReason: ""},
		{FormID: 8, FormNo: "CF-2026-008", Action: "create", Operator: "registrar", OperatorRole: "registrar", FromStatus: "", ToStatus: "draft", ExceptionReason: ""},
		{FormID: 8, FormNo: "CF-2026-008", Action: "rectify", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "pending_rectify", ExceptionReason: ""},
		{FormID: 8, FormNo: "CF-2026-008", Action: "process", Operator: "supervisor", OperatorRole: "supervisor", FromStatus: "pending_process", ToStatus: "pending_review", EvidenceIDs: "1", ExceptionReason: ""},
		{FormID: 8, FormNo: "CF-2026-008", Action: "review", Operator: "reviewer", OperatorRole: "reviewer", FromStatus: "pending_review", ToStatus: "archived", EvidenceIDs: "2", ExceptionReason: ""},
	}

	for _, t := range trails {
		_, err := tx.Exec(
			"INSERT INTO audit_trails (form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			t.FormID, t.FormNo, t.Action, t.Operator, t.OperatorRole, t.FromStatus, t.ToStatus, t.EvidenceIDs, t.ExceptionReason,
		)
		if err != nil {
			return fmt.Errorf("failed to seed audit trail: %w", err)
		}
	}

	_, err = tx.Exec(
		"INSERT INTO batch_imports (batch_no, total, success_count, fail_count, status) VALUES (?, ?, ?, ?, ?)",
		"BI-2026-001", 4, 2, 2, "completed",
	)
	if err != nil {
		return fmt.Errorf("failed to seed batch import: %w", err)
	}

	items := []BatchImportItem{
		{BatchID: 1, FormNo: "CF-2026-009", Title: "批量导入-成功单1", Result: "success"},
		{BatchID: 1, FormNo: "CF-2026-010", Title: "批量导入-成功单2", Result: "success"},
		{BatchID: 1, FormNo: "CF-2026-011", Title: "批量导入-缺证据", Result: "fail", FailReason: "missing_evidence", FailDetail: "未上传支撑证据文件"},
		{BatchID: 1, FormNo: "CF-2026-012", Title: "批量导入-状态冲突", Result: "fail", FailReason: "status_conflict", FailDetail: "该发布确认单正在被其他用户处理"},
	}

	for _, item := range items {
		_, err := tx.Exec(
			"INSERT INTO batch_import_items (batch_id, form_no, title, result, fail_reason, fail_detail) VALUES (?, ?, ?, ?, ?, ?)",
			item.BatchID, item.FormNo, item.Title, item.Result, item.FailReason, item.FailDetail,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch import item: %w", err)
		}
	}

	// BI-2026-002 批量推进演示批次
	batchForms := []ConfirmationForm{
		{FormNo: "CF-2026-A1", Title: "批量推进样例-缺证据", Version: 1, Status: "draft", ConflictType: "status_conflict", ConflictReason: "missing_evidence: 推进到pending_process需要上传支撑证据", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-A2", Title: "批量推进样例-越权", Version: 1, Status: "draft", ConflictType: "status_conflict", ConflictReason: "unauthorized: 当前角色supervisor无权推进到pending_process，需registrar角色", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-A3", Title: "批量推进样例-旧版本版本冲突", Version: 3, Status: "pending_process", ConflictType: "version_conflict", ConflictReason: "version_conflict: 客户端版本v2，服务端版本v3", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-A4", Title: "批量推进样例-状态冲突", Version: 1, Status: "archived", ConflictType: "status_conflict", ConflictReason: "status_conflict: 已归档表单无法变更状态", CreatedBy: "reviewer", CurrentHandler: "reviewer"},
		{FormNo: "CF-2026-A5", Title: "批量推进样例-成功1", Version: 1, Status: "draft", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-A6", Title: "批量推进样例-成功2", Version: 1, Status: "pending_rectify", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-A7", Title: "批量推进样例-成功3", Version: 1, Status: "pending_process", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-A8", Title: "批量推进样例-成功4", Version: 1, Status: "pending_review", CreatedBy: "supervisor", CurrentHandler: "reviewer"},
	}

	for _, f := range batchForms {
		_, err := tx.Exec(
			"INSERT INTO confirmation_forms (form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			f.FormNo, f.Title, f.Version, f.Status, f.ConflictType, f.ConflictReason, f.CreatedBy, f.CurrentHandler,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch form %s: %w", f.FormNo, err)
		}
	}

	_, err = tx.Exec(
		"INSERT INTO batch_imports (batch_no, total, success_count, fail_count, status) VALUES (?, ?, ?, ?, ?)",
		"BI-2026-002", 8, 8, 0, "completed",
	)
	if err != nil {
		return fmt.Errorf("failed to seed batch import BI-2026-002: %w", err)
	}

	batchImportItems := []BatchImportItem{
		{BatchID: 2, FormNo: "CF-2026-A1", Title: "批量推进样例-缺证据", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A2", Title: "批量推进样例-越权", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A3", Title: "批量推进样例-旧版本", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A4", Title: "批量推进样例-状态冲突", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A5", Title: "批量推进样例-成功1", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A6", Title: "批量推进样例-成功2", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A7", Title: "批量推进样例-成功3", Result: "success"},
		{BatchID: 2, FormNo: "CF-2026-A8", Title: "批量推进样例-成功4", Result: "success"},
	}

	for _, item := range batchImportItems {
		_, err := tx.Exec(
			"INSERT INTO batch_import_items (batch_id, form_no, title, result, fail_reason, fail_detail) VALUES (?, ?, ?, ?, ?, ?)",
			item.BatchID, item.FormNo, item.Title, item.Result, item.FailReason, item.FailDetail,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch import item %s: %w", item.FormNo, err)
		}
	}

	batchAdvanceTrails := []AuditTrail{
		{FormID: 9, FormNo: "CF-2026-A1", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "draft", EvidenceIDs: "", ExceptionReason: "[batch_no: BI-2026-002] missing_evidence: 推进到pending_process需要上传支撑证据"},
		{FormID: 10, FormNo: "CF-2026-A2", Action: "batch_advance", Operator: "supervisor", OperatorRole: "supervisor", FromStatus: "draft", ToStatus: "draft", EvidenceIDs: "1,2", ExceptionReason: "[batch_no: BI-2026-002] unauthorized: 当前角色supervisor无权推进到pending_process，需registrar角色"},
		{FormID: 11, FormNo: "CF-2026-A3", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "pending_rectify", ToStatus: "pending_process", EvidenceIDs: "3", ExceptionReason: "[batch_no: BI-2026-002] version_conflict: 客户端版本v2，服务端版本v3"},
		{FormID: 12, FormNo: "CF-2026-A4", Action: "batch_advance", Operator: "reviewer", OperatorRole: "reviewer", FromStatus: "archived", ToStatus: "archived", EvidenceIDs: "4", ExceptionReason: "[batch_no: BI-2026-002] status_conflict: 已归档表单无法变更状态"},
		{FormID: 13, FormNo: "CF-2026-A5", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "pending_process", EvidenceIDs: "5", ExceptionReason: "[batch_no: BI-2026-002]"},
		{FormID: 14, FormNo: "CF-2026-A6", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "pending_rectify", ToStatus: "pending_process", EvidenceIDs: "6", ExceptionReason: "[batch_no: BI-2026-002]"},
		{FormID: 15, FormNo: "CF-2026-A7", Action: "batch_advance", Operator: "supervisor", OperatorRole: "supervisor", FromStatus: "pending_process", ToStatus: "pending_review", EvidenceIDs: "7", ExceptionReason: "[batch_no: BI-2026-002]"},
		{FormID: 16, FormNo: "CF-2026-A8", Action: "batch_advance", Operator: "reviewer", OperatorRole: "reviewer", FromStatus: "pending_review", ToStatus: "archived", EvidenceIDs: "8", ExceptionReason: "[batch_no: BI-2026-002]"},
	}

	for _, t := range batchAdvanceTrails {
		_, err := tx.Exec(
			"INSERT INTO audit_trails (form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			t.FormID, t.FormNo, t.Action, t.Operator, t.OperatorRole, t.FromStatus, t.ToStatus, t.EvidenceIDs, t.ExceptionReason,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch advance audit trail %s: %w", t.FormNo, err)
		}
	}

	batch3Forms := []ConfirmationForm{
		{FormNo: "CF-2026-B1", Title: "多角色推进-登记员补正1", Version: 1, Status: "draft", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-B2", Title: "多角色推进-登记员补正2", Version: 1, Status: "pending_rectify", CreatedBy: "registrar", CurrentHandler: "registrar"},
		{FormNo: "CF-2026-B3", Title: "多角色推进-审核主管办理1", Version: 1, Status: "pending_process", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-B4", Title: "多角色推进-审核主管办理2", Version: 2, Status: "pending_process", ConflictType: "version_conflict", ConflictReason: "客户端版本v1，服务端版本v2", CreatedBy: "registrar", CurrentHandler: "supervisor"},
		{FormNo: "CF-2026-B5", Title: "多角色推进-复核负责人归档1", Version: 1, Status: "pending_review", CreatedBy: "supervisor", CurrentHandler: "reviewer"},
		{FormNo: "CF-2026-B6", Title: "多角色推进-复核负责人归档2", Version: 1, Status: "pending_review", CreatedBy: "supervisor", CurrentHandler: "reviewer"},
	}

	for _, f := range batch3Forms {
		_, err := tx.Exec(
			"INSERT INTO confirmation_forms (form_no, title, version, status, conflict_type, conflict_reason, created_by, current_handler) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			f.FormNo, f.Title, f.Version, f.Status, f.ConflictType, f.ConflictReason, f.CreatedBy, f.CurrentHandler,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch3 form %s: %w", f.FormNo, err)
		}
	}

	_, err = tx.Exec(
		"INSERT INTO batch_imports (batch_no, total, success_count, fail_count, status) VALUES (?, ?, ?, ?, ?)",
		"BI-2026-003", 6, 6, 0, "completed",
	)
	if err != nil {
		return fmt.Errorf("failed to seed batch import BI-2026-003: %w", err)
	}

	batch3Items := []BatchImportItem{
		{BatchID: 3, FormNo: "CF-2026-B1", Title: "多角色推进-登记员补正1", Result: "success"},
		{BatchID: 3, FormNo: "CF-2026-B2", Title: "多角色推进-登记员补正2", Result: "success"},
		{BatchID: 3, FormNo: "CF-2026-B3", Title: "多角色推进-审核主管办理1", Result: "success"},
		{BatchID: 3, FormNo: "CF-2026-B4", Title: "多角色推进-审核主管办理2", Result: "success"},
		{BatchID: 3, FormNo: "CF-2026-B5", Title: "多角色推进-复核负责人归档1", Result: "success"},
		{BatchID: 3, FormNo: "CF-2026-B6", Title: "多角色推进-复核负责人归档2", Result: "success"},
	}

	for _, item := range batch3Items {
		_, err := tx.Exec(
			"INSERT INTO batch_import_items (batch_id, form_no, title, result, fail_reason, fail_detail) VALUES (?, ?, ?, ?, ?, ?)",
			item.BatchID, item.FormNo, item.Title, item.Result, item.FailReason, item.FailDetail,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch3 import item %s: %w", item.FormNo, err)
		}
	}

	batch3AdvanceTrails := []AuditTrail{
		{FormID: 17, FormNo: "CF-2026-B1", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "draft", ToStatus: "pending_process", EvidenceIDs: "9", ExceptionReason: "[batch_no: BI-2026-003]"},
		{FormID: 18, FormNo: "CF-2026-B2", Action: "batch_advance", Operator: "registrar", OperatorRole: "registrar", FromStatus: "pending_rectify", ToStatus: "pending_process", EvidenceIDs: "10", ExceptionReason: "[batch_no: BI-2026-003]"},
		{FormID: 19, FormNo: "CF-2026-B3", Action: "batch_advance", Operator: "supervisor", OperatorRole: "supervisor", FromStatus: "pending_process", ToStatus: "pending_review", EvidenceIDs: "11", ExceptionReason: "[batch_no: BI-2026-003]"},
		{FormID: 20, FormNo: "CF-2026-B4", Action: "batch_advance", Operator: "supervisor", OperatorRole: "supervisor", FromStatus: "pending_process", ToStatus: "pending_review", EvidenceIDs: "12", ExceptionReason: "[batch_no: BI-2026-003] version_conflict: 客户端版本v1，服务端版本v2"},
		{FormID: 21, FormNo: "CF-2026-B5", Action: "batch_advance", Operator: "reviewer", OperatorRole: "reviewer", FromStatus: "pending_review", ToStatus: "archived", EvidenceIDs: "13", ExceptionReason: "[batch_no: BI-2026-003]"},
		{FormID: 22, FormNo: "CF-2026-B6", Action: "batch_advance", Operator: "reviewer", OperatorRole: "reviewer", FromStatus: "pending_review", ToStatus: "archived", EvidenceIDs: "14", ExceptionReason: "[batch_no: BI-2026-003]"},
	}

	for _, t := range batch3AdvanceTrails {
		_, err := tx.Exec(
			"INSERT INTO audit_trails (form_id, form_no, action, operator, operator_role, from_status, to_status, evidence_ids, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			t.FormID, t.FormNo, t.Action, t.Operator, t.OperatorRole, t.FromStatus, t.ToStatus, t.EvidenceIDs, t.ExceptionReason,
		)
		if err != nil {
			return fmt.Errorf("failed to seed batch3 advance audit trail %s: %w", t.FormNo, err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit seed data: %w", err)
	}

	log.Println("Database seeded successfully")
	return nil
}
