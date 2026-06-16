package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

var DB *sql.DB

func InitDB() error {
	dataDir := filepath.Join(".", "data")
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return fmt.Errorf("failed to create data directory: %w", err)
	}

	dbPath := filepath.Join(dataDir, "appointment.db")
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}

	if err = createTables(); err != nil {
		return fmt.Errorf("failed to create tables: %w", err)
	}

	if err = seedUsers(); err != nil {
		return fmt.Errorf("failed to seed users: %w", err)
	}

	if err = seedForms(); err != nil {
		return fmt.Errorf("failed to seed forms: %w", err)
	}

	return nil
}

func createTables() error {
	_, err := DB.Exec(`
		CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL,
			display_name TEXT NOT NULL
		);
	`)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		CREATE TABLE IF NOT EXISTS appointment_forms (
			id TEXT PRIMARY KEY,
			ticket_number TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending_sign',
			priority TEXT NOT NULL DEFAULT 'medium',
			responsible_person TEXT NOT NULL,
			current_handler TEXT NOT NULL,
			current_handler_role TEXT NOT NULL,
			window_number TEXT NOT NULL,
			deadline DATETIME NOT NULL,
			exception_tags TEXT DEFAULT '[]',
			attachments TEXT DEFAULT '[]',
			processing_result TEXT DEFAULT '',
			return_reason TEXT DEFAULT '',
			audit_remarks TEXT DEFAULT '',
			missing_evidence_reason TEXT DEFAULT '',
			version INTEGER NOT NULL DEFAULT 1,
			created_by TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);
	`)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		CREATE TABLE IF NOT EXISTS audit_trails (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT DEFAULT '',
			to_status TEXT DEFAULT '',
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			remarks TEXT DEFAULT '',
			created_at DATETIME NOT NULL,
			FOREIGN KEY (form_id) REFERENCES appointment_forms(id)
		);
	`)
	return err
}

func seedUsers() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	users := []struct {
		id, username, password, role, displayName string
	}{
		{"user-clerk01", "clerk01", "clerk123", "window_clerk", "窗口受理员"},
		{"user-officer01", "officer01", "officer123", "approval_officer", "审批科员"},
		{"user-manager01", "manager01", "manager123", "hall_manager", "大厅负责人"},
	}

	for _, u := range users {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(u.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		_, err = DB.Exec(
			"INSERT INTO users (id, username, password, role, display_name) VALUES (?, ?, ?, ?, ?)",
			u.id, u.username, string(hashedPassword), u.role, u.displayName,
		)
		if err != nil {
			return err
		}
	}

	return nil
}

func seedForms() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM appointment_forms").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	now := time.Now()
	day24h := 24 * time.Hour

	type seedForm struct {
		id                 string
		ticketNumber       string
		status             string
		priority           string
		responsiblePerson  string
		currentHandler     string
		currentHandlerRole string
		windowNumber       string
		deadlineOffset     time.Duration
		exceptionTags      string
		processingResult   string
		returnReason       string
		auditRemarks       string
		missingEvidence    string
		version            int
		createdBy          string
	}

	forms := []seedForm{
		{
			id:                 "form-demo-001",
			ticketNumber:       "A260615001",
			status:             "pending_sign",
			priority:           "high",
			responsiblePerson:  "张伟",
			currentHandler:     "审批科员办理池",
			currentHandlerRole: "approval_officer",
			windowNumber:       "W1",
			deadlineOffset:     6 * day24h,
			exceptionTags:      "[]",
			processingResult:   "已提交，进入审批科员办理池",
			auditRemarks:       "月底集中办理件，优先级高",
			missingEvidence:    "",
			version:            1,
			createdBy:          "clerk01",
		},
		{
			id:                 "form-demo-002",
			ticketNumber:       "A260615002",
			status:             "pending_sign",
			priority:           "medium",
			responsiblePerson:  "李娜",
			currentHandler:     "审批科员办理池",
			currentHandlerRole: "approval_officer",
			windowNumber:       "W2",
			deadlineOffset:     12 * time.Hour,
			exceptionTags:      "[]",
			processingResult:   "已提交，进入审批科员办理池",
			auditRemarks:       "普通件，临期提醒",
			missingEvidence:    "",
			version:            1,
			createdBy:          "clerk01",
		},
		{
			id:                 "form-demo-003",
			ticketNumber:       "A260615003",
			status:             "pending_sign",
			priority:           "high",
			responsiblePerson:  "王芳",
			currentHandler:     "审批科员办理池",
			currentHandlerRole: "approval_officer",
			windowNumber:       "W3",
			deadlineOffset:     -2 * day24h,
			exceptionTags:      "[\"逾期\"]",
			processingResult:   "已逾期，待签收",
			auditRemarks:       "已逾期，请尽快处理",
			missingEvidence:    "系统超时提醒功能维护中，无截图证据",
			version:            1,
			createdBy:          "clerk01",
		},
		{
			id:                 "form-demo-004",
			ticketNumber:       "A260615004",
			status:             "signed",
			priority:           "high",
			responsiblePerson:  "刘强",
			currentHandler:     "officer01",
			currentHandlerRole: "approval_officer",
			windowNumber:       "W1",
			deadlineOffset:     5 * day24h,
			exceptionTags:      "[]",
			processingResult:   "已签收，待确认",
			auditRemarks:       "材料齐全，已签收，请大厅负责人确认",
			missingEvidence:    "",
			version:            2,
			createdBy:          "clerk01",
		},
		{
			id:                 "form-demo-005",
			ticketNumber:       "A260615005",
			status:             "exception_return",
			priority:           "medium",
			responsiblePerson:  "陈静",
			currentHandler:     "clerk01",
			currentHandlerRole: "window_clerk",
			windowNumber:       "W2",
			deadlineOffset:     8 * day24h,
			exceptionTags:      "[\"缺材料\"]",
			processingResult:   "已退回: 缺少身份证复印件和申请表",
			returnReason:       "缺少身份证复印件和申请表",
			auditRemarks:       "材料不齐全，退回补充",
			missingEvidence:    "",
			version:            2,
			createdBy:          "clerk01",
		},
		{
			id:                 "form-demo-006",
			ticketNumber:       "A260615006",
			status:             "confirmed",
			priority:           "low",
			responsiblePerson:  "赵磊",
			currentHandler:     "manager01",
			currentHandlerRole: "hall_manager",
			windowNumber:       "W3",
			deadlineOffset:     10 * day24h,
			exceptionTags:      "[]",
			processingResult:   "已确认完成",
			auditRemarks:       "已完成审核，确认办结",
			missingEvidence:    "",
			version:            3,
			createdBy:          "clerk01",
		},
	}

	for _, f := range forms {
		deadline := now.Add(f.deadlineOffset).Format(time.RFC3339)
		createdAt := now.Add(-1 * day24h).Format(time.RFC3339)
		updatedAt := now.Add(-2 * time.Hour).Format(time.RFC3339)
		if f.status == "pending_sign" {
			updatedAt = createdAt
		}

		_, err := DB.Exec(`
			INSERT INTO appointment_forms (
				id, ticket_number, status, priority, responsible_person,
				current_handler, current_handler_role, window_number,
				deadline, exception_tags, attachments, processing_result,
				return_reason, audit_remarks, missing_evidence_reason,
				version, created_by, created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?)`,
			f.id, f.ticketNumber, f.status, f.priority, f.responsiblePerson,
			f.currentHandler, f.currentHandlerRole, f.windowNumber,
			deadline, f.exceptionTags, f.processingResult,
			f.returnReason, f.auditRemarks, f.missingEvidence,
			f.version, f.createdBy, createdAt, updatedAt,
		)
		if err != nil {
			return fmt.Errorf("failed to seed form %s: %w", f.ticketNumber, err)
		}
	}

	trails := []struct {
		formID       string
		action       string
		fromStatus   string
		toStatus     string
		operator     string
		operatorRole string
		remarks      string
		offsetHours  int
	}{
		{"form-demo-001", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -24},
		{"form-demo-002", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -20},
		{"form-demo-003", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -72},
		{"form-demo-004", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -48},
		{"form-demo-004", "签收", "pending_sign", "signed", "officer01", "approval_officer", "材料齐全，已签收", -6},
		{"form-demo-005", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -36},
		{"form-demo-005", "退回", "pending_sign", "exception_return", "officer01", "approval_officer", "缺少身份证复印件和申请表", -12},
		{"form-demo-006", "创建", "", "pending_sign", "clerk01", "window_clerk", "已提交，进入审批科员办理池", -96},
		{"form-demo-006", "签收", "pending_sign", "signed", "officer01", "approval_officer", "材料齐全，同意签收", -72},
		{"form-demo-006", "确认", "signed", "confirmed", "manager01", "hall_manager", "已完成审核，确认办结", -6},
	}

	for _, t := range trails {
		createdAt := now.Add(time.Duration(t.offsetHours) * time.Hour).Format(time.RFC3339)
		_, err := DB.Exec(`
			INSERT INTO audit_trails (id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			uuid.New().String(), t.formID, t.action, t.fromStatus, t.toStatus,
			t.operator, t.operatorRole, t.remarks, createdAt,
		)
		if err != nil {
			return fmt.Errorf("failed to seed audit trail for %s: %w", t.formID, err)
		}
	}

	return nil
}
