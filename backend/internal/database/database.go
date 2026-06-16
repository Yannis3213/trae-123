package database

import (
	"database/sql"
	"log"
	"park-investment-system/internal/models"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return err
	}

	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(25)
	DB.SetConnMaxLifetime(5 * time.Minute)

	if err = createTables(); err != nil {
		return err
	}

	log.Println("Database initialized successfully")
	return nil
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL,
			name TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS enterprise_applications (
			id TEXT PRIMARY KEY,
			application_no TEXT UNIQUE NOT NULL,
			enterprise_name TEXT NOT NULL,
			unified_credit_code TEXT,
			legal_person TEXT,
			contact_person TEXT,
			contact_phone TEXT,
			industry_category TEXT,
			registered_capital TEXT,
			intended_park_area TEXT,
			lease_area REAL DEFAULT 0,
			business_scope TEXT,
			status TEXT NOT NULL,
			sub_status TEXT,
			current_node TEXT NOT NULL,
			warning_status TEXT NOT NULL DEFAULT 'normal',
			assigned_to TEXT,
			assigned_to_name TEXT,
			submitted_by TEXT,
			submitted_by_name TEXT,
			submitted_at DATETIME,
			expected_finish_date DATETIME,
			actual_finish_date DATETIME,
			node_deadline DATETIME,
			is_overdue INTEGER DEFAULT 0,
			overdue_days INTEGER DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (assigned_to) REFERENCES users(id),
			FOREIGN KEY (submitted_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS qualification_reviews (
			id TEXT PRIMARY KEY,
			application_id TEXT NOT NULL,
			business_license TEXT,
			id_card TEXT,
			proof_of_capital TEXT,
			lease_contract TEXT,
			other_materials TEXT,
			review_opinion TEXT,
			review_result TEXT,
			reject_reason TEXT,
			reviewed_by TEXT,
			reviewed_by_name TEXT,
			reviewed_at DATETIME,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES enterprise_applications(id) ON DELETE CASCADE,
			FOREIGN KEY (reviewed_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS enterprise_registrations (
			id TEXT PRIMARY KEY,
			application_id TEXT NOT NULL,
			registration_no TEXT,
			registration_date DATETIME,
			park_area TEXT,
			floor TEXT,
			room_number TEXT,
			confirm_opinion TEXT,
			confirmed_by TEXT,
			confirmed_by_name TEXT,
			confirmed_at DATETIME,
			is_registered INTEGER DEFAULT 0,
			remarks TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES enterprise_applications(id) ON DELETE CASCADE,
			FOREIGN KEY (confirmed_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS audit_trails (
			id TEXT PRIMARY KEY,
			application_id TEXT NOT NULL,
			node TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT,
			to_status TEXT,
			operator TEXT NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			remark TEXT,
			evidence TEXT,
			reject_reason TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES enterprise_applications(id) ON DELETE CASCADE,
			FOREIGN KEY (operator) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id TEXT PRIMARY KEY,
			application_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER DEFAULT 0,
			uploaded_by TEXT,
			uploaded_by_name TEXT,
			uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES enterprise_applications(id) ON DELETE CASCADE,
			FOREIGN KEY (uploaded_by) REFERENCES users(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_status ON enterprise_applications(status)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_node ON enterprise_applications(current_node)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_warning ON enterprise_applications(warning_status)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_assigned ON enterprise_applications(assigned_to)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_applications ON audit_trails(application_id)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			log.Printf("Error executing statement: %v", err)
			return err
		}
	}

	return nil
}

func UpdateWarningStatus() error {
	now := time.Now()
	threeDaysLater := now.AddDate(0, 0, 3)

	_, err := DB.Exec(`
		UPDATE enterprise_applications 
		SET warning_status = CASE
			WHEN node_deadline < ? THEN 'overdue'
			WHEN node_deadline <= ? THEN 'nearing'
			ELSE 'normal'
		END,
		is_overdue = CASE WHEN node_deadline < ? THEN 1 ELSE 0 END,
		overdue_days = CASE WHEN node_deadline < ? THEN CAST(julianday(?) - julianday(node_deadline) AS INTEGER) ELSE 0 END,
		updated_at = ?
		WHERE status NOT IN ('completed', 'rejected')
	`, now, threeDaysLater, now, now, now, now)

	return err
}

func UpdateWarningStatusForApp(id string) error {
	now := time.Now()
	threeDaysLater := now.AddDate(0, 0, 3)

	_, err := DB.Exec(`
		UPDATE enterprise_applications 
		SET warning_status = CASE
			WHEN node_deadline < ? THEN 'overdue'
			WHEN node_deadline <= ? THEN 'nearing'
			ELSE 'normal'
		END,
		is_overdue = CASE WHEN node_deadline < ? THEN 1 ELSE 0 END,
		overdue_days = CASE WHEN node_deadline < ? THEN CAST(julianday(?) - julianday(node_deadline) AS INTEGER) ELSE 0 END,
		updated_at = ?
		WHERE id = ?
	`, now, threeDaysLater, now, now, now, now, id)

	return err
}

func GetStatusLabel(status string) string {
	labels := map[string]string{
		models.StatusPending:     "待处理",
		models.StatusAssigned:    "已分派",
		models.StatusProcessing:  "处理中",
		models.StatusReviewing:   "审核中",
		models.StatusRejected:    "已退回",
		models.StatusRegistering: "登记中",
		models.StatusCompleted:   "已完成",
	}
	if label, ok := labels[status]; ok {
		return label
	}
	return status
}

func GetSubStatusLabel(subStatus string) string {
	labels := map[string]string{
		models.SubStatusToAssign:    "待分派",
		models.SubStatusAssigned:    "已分派",
		models.SubStatusTransferred: "已转办",
		models.SubStatusVisited:     "已回访",
		models.SubStatusToReview:    "待审核",
		models.SubStatusReviewing:   "审核中",
		models.SubStatusRejected:    "已退回",
		models.SubStatusToConfirm:   "待确认",
		models.SubStatusConfirmed:   "已确认",
	}
	if label, ok := labels[subStatus]; ok {
		return label
	}
	return subStatus
}

func GetNodeLabel(node string) string {
	labels := map[string]string{
		models.NodeApply:     "入驻申请",
		models.NodeReview:    "资质审核",
		models.NodeRegister:  "企业入驻单登记",
		models.NodeCompleted: "已完成",
	}
	if label, ok := labels[node]; ok {
		return label
	}
	return node
}

func GetWarningLabel(warning string) string {
	labels := map[string]string{
		models.WarningNormal:  "正常",
		models.WarningNearing: "临期",
		models.WarningOverdue: "逾期",
	}
	if label, ok := labels[warning]; ok {
		return label
	}
	return warning
}
