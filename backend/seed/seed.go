package seed

import (
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
)

func SeedDatabase(db *sql.DB) error {
	if err := seedUsers(db); err != nil {
		return fmt.Errorf("failed to seed users: %w", err)
	}

	if err := seedBillingChanges(db); err != nil {
		return fmt.Errorf("failed to seed billing changes: %w", err)
	}

	return nil
}

func seedUsers(db *sql.DB) error {
	users := []struct {
		id       string
		username string
		password string
		name     string
		role     string
		station  string
		phone    string
	}{
		{
			id:       uuid.NewString(),
			username: "station01",
			password: "123456",
			name:     "张值班",
			role:     "station_attendant",
			station:  "朝阳公园充电站",
			phone:    "13800138001",
		},
		{
			id:       uuid.NewString(),
			username: "maintenance01",
			password: "123456",
			name:     "李运维",
			role:     "maintenance_engineer",
			station:  "东区运维组",
			phone:    "13800138002",
		},
		{
			id:       uuid.NewString(),
			username: "manager01",
			password: "123456",
			name:     "王经理",
			role:     "operation_manager",
			station:  "运营中心",
			phone:    "13800138003",
		},
		{
			id:       uuid.NewString(),
			username: "auditor01",
			password: "123456",
			name:     "赵审计",
			role:     "auditor",
			station:  "审计部",
			phone:    "13800138004",
		},
	}

	for _, u := range users {
		var exists int
		err := db.QueryRow("SELECT COUNT(*) FROM users WHERE username = ?", u.username).Scan(&exists)
		if err != nil {
			return err
		}
		if exists > 0 {
			continue
		}

		_, err = db.Exec(`
			INSERT INTO users (id, username, password, name, role, station, phone)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, u.id, u.username, u.password, u.name, u.role, u.station, u.phone)
		if err != nil {
			return err
		}
	}

	return nil
}

func getUserIDByUsername(db *sql.DB, username string) (string, error) {
	var id string
	err := db.QueryRow("SELECT id FROM users WHERE username = ?", username).Scan(&id)
	return id, err
}

func seedBillingChanges(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM billing_changes").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	stationID, err := getUserIDByUsername(db, "station01")
	if err != nil {
		return err
	}
	maintenanceID, err := getUserIDByUsername(db, "maintenance01")
	if err != nil {
		return err
	}
	managerID, err := getUserIDByUsername(db, "manager01")
	if err != nil {
		return err
	}

	now := time.Now()

	billingChanges := []struct {
		id                   string
		orderNo              string
		stationName          string
		chargerNo            string
		changeType           string
		oldRate              float64
		newRate              float64
		effectiveDate        string
		reason               string
		status               string
		currentHandler       string
		currentHandlerRole   string
		createdBy            string
		verifyDeadline       time.Time
		reviewDeadline       time.Time
		version              int
		exceptionReason      string
		exceptionCode        string
		isOverdue            int
	}{
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0001",
			stationName:       "朝阳公园充电站",
			chargerNo:         "C-001",
			changeType:        "peak_rate_adjust",
			oldRate:           1.2,
			newRate:           1.5,
			effectiveDate:     "2026-06-15",
			reason:            "尖峰时段电价调整，根据发改委最新文件执行",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 2),
			reviewDeadline:    now.AddDate(0, 0, 5),
			version:           1,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0002",
			stationName:       "朝阳公园充电站",
			chargerNo:         "C-002",
			changeType:        "valley_rate_adjust",
			oldRate:           0.6,
			newRate:           0.5,
			effectiveDate:     "2026-06-20",
			reason:            "低谷时段优惠政策调整",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 1),
			reviewDeadline:    now.AddDate(0, 0, 4),
			version:           1,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0003",
			stationName:       "国贸充电站",
			chargerNo:         "G-005",
			changeType:        "service_fee_adjust",
			oldRate:           0.8,
			newRate:           0.9,
			effectiveDate:     "2026-06-18",
			reason:            "服务费上调，覆盖设备维护成本",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -1),
			reviewDeadline:    now.AddDate(0, 0, 2),
			version:           1,
			exceptionReason:   "核验超时，已超过核验截止日期",
			exceptionCode:     "VERIFY_TIMEOUT",
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0004",
			stationName:       "望京充电站",
			chargerNo:         "W-003",
			changeType:        "peak_rate_adjust",
			oldRate:           1.3,
			newRate:           1.6,
			effectiveDate:     "2026-06-16",
			reason:            "夏季尖峰电价调整",
			status:            "verify_fail",
			currentHandler:    stationID,
			currentHandlerRole: "station_attendant",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 3),
			reviewDeadline:    now.AddDate(0, 0, 6),
			version:           2,
			exceptionReason:   "缺少电价调整文件扫描件，需补充上传官方文件",
			exceptionCode:     "MISSING_EVIDENCE",
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0005",
			stationName:       "朝阳公园充电站",
			chargerNo:         "C-003",
			changeType:        "flat_rate_adjust",
			oldRate:           0.9,
			newRate:           1.0,
			effectiveDate:     "2026-06-10",
			reason:            "平时段电价微调",
			status:            "to_review",
			currentHandler:    managerID,
			currentHandlerRole: "operation_manager",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -2),
			reviewDeadline:    now.AddDate(0, 0, 1),
			version:           2,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0006",
			stationName:       "三里屯充电站",
			chargerNo:         "S-008",
			changeType:        "valley_rate_adjust",
			oldRate:           0.55,
			newRate:           0.48,
			effectiveDate:     "2026-06-25",
			reason:            "夜间充电优惠活动",
			status:            "to_review",
			currentHandler:    managerID,
			currentHandlerRole: "operation_manager",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 5),
			reviewDeadline:    now.AddDate(0, 0, 8),
			version:           2,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0007",
			stationName:       "国贸充电站",
			chargerNo:         "G-002",
			changeType:        "service_fee_adjust",
			oldRate:           0.7,
			newRate:           0.75,
			effectiveDate:     "2026-06-05",
			reason:            "季度服务费调整",
			status:            "completed",
			currentHandler:    stationID,
			currentHandlerRole: "station_attendant",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -10),
			reviewDeadline:    now.AddDate(0, 0, -7),
			version:           1,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0008",
			stationName:       "望京充电站",
			chargerNo:         "W-001",
			changeType:        "peak_rate_adjust",
			oldRate:           1.25,
			newRate:           1.55,
			effectiveDate:     "2026-06-22",
			reason:            "夏季用电高峰电价调整",
			status:            "to_review",
			currentHandler:    managerID,
			currentHandlerRole: "operation_manager",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -3),
			reviewDeadline:    now.AddDate(0, 0, -1),
			version:           1,
			exceptionReason:   "复核临期，请尽快处理",
			exceptionCode:     "REVIEW_SOON_EXPIRE",
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0009",
			stationName:       "朝阳公园充电站",
			chargerNo:         "C-005",
			changeType:        "flat_rate_adjust",
			oldRate:           0.85,
			newRate:           0.95,
			effectiveDate:     "2026-06-28",
			reason:            "平时段电价调整",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 5),
			reviewDeadline:    now.AddDate(0, 0, 10),
			version:           1,
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0010",
			stationName:       "三里屯充电站",
			chargerNo:         "S-003",
			changeType:        "service_fee_adjust",
			oldRate:           0.65,
			newRate:           0.7,
			effectiveDate:     "2026-06-12",
			reason:            "服务费调整",
			status:            "review_fail",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -5),
			reviewDeadline:    now.AddDate(0, 0, -2),
			version:           2,
			exceptionReason:   "复核不通过：调整幅度超过5%需提供详细成本分析报告",
			exceptionCode:     "REVIEW_REJECTED",
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0011",
			stationName:       "朝阳公园充电站",
			chargerNo:         "C-007",
			changeType:        "peak_rate_adjust",
			oldRate:           1.0,
			newRate:           1.3,
			effectiveDate:     "2026-06-20",
			reason:            "尖峰电价调整（版本冲突演示）",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, 3),
			reviewDeadline:    now.AddDate(0, 0, 7),
			version:           3,
			exceptionReason:   "核验失败后已被站点值班员重新提交，版本已变更",
			exceptionCode:     "VERSION_CONFLICT_DEMO",
		},
		{
			id:                uuid.NewString(),
			orderNo:           "BC-2026-0012",
			stationName:       "亦庄开发区充电站",
			chargerNo:         "D-004",
			changeType:        "off_peak_rate_adjust",
			oldRate:           0.5,
			newRate:           0.55,
			effectiveDate:     "2026-06-10",
			reason:            "谷段电价调整（逾期版本冲突演示）",
			status:            "to_verify",
			currentHandler:    maintenanceID,
			currentHandlerRole: "maintenance_engineer",
			createdBy:         stationID,
			verifyDeadline:    now.AddDate(0, 0, -3),
			reviewDeadline:    now.AddDate(0, 0, 1),
			version:           2,
			exceptionReason:   "单据已逾期，且发生过版本冲突，请确认数据后再处理",
			exceptionCode:     "EXPIRED_VERSION_CONFLICT",
		},
	}

	for _, bc := range billingChanges {
		_, err = db.Exec(`
			INSERT INTO billing_changes (
				id, order_no, station_name, charger_no, change_type,
				old_rate, new_rate, effective_date, reason, status,
				current_handler, current_handler_role, created_by,
				verify_deadline, review_deadline, version,
				exception_reason, exception_code, is_overdue
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, bc.id, bc.orderNo, bc.stationName, bc.chargerNo, bc.changeType,
			bc.oldRate, bc.newRate, bc.effectiveDate, bc.reason, bc.status,
			bc.currentHandler, bc.currentHandlerRole, bc.createdBy,
			bc.verifyDeadline, bc.reviewDeadline, bc.version,
			bc.exceptionReason, bc.exceptionCode, bc.isOverdue)
		if err != nil {
			return fmt.Errorf("failed to insert billing change %s: %w", bc.orderNo, err)
		}

		if err := seedAuditTrails(db, bc.id, bc.orderNo, bc.status, bc.createdBy, bc.version); err != nil {
			return err
		}

		if err := seedProcessingRecords(db, bc.id, bc.status, bc.createdBy, maintenanceID, managerID, bc.version); err != nil {
			return err
		}

		if err := seedAttachments(db, bc.id, bc.status, bc.createdBy, stationID); err != nil {
			return err
		}

		if bc.exceptionCode != "" {
			if err := seedExceptionReasons(db, bc.id, bc.exceptionReason, bc.exceptionCode, bc.status, maintenanceID, managerID); err != nil {
				return err
			}
		}
	}

	_, _ = db.Exec(`
		UPDATE billing_changes 
		SET is_overdue = 1 
		WHERE (verify_deadline < ? AND status IN ('to_verify', 'to_review', 'verify_fail', 'review_fail'))
		   OR (review_deadline < ? AND status = 'to_review')
	`, time.Now(), time.Now())

	return nil
}

func seedAuditTrails(db *sql.DB, id, orderNo, status, createdBy string, version int) error {
	now := time.Now()
	actions := []struct {
		action   string
		status   string
		operator string
		role     string
		remarks  string
		offset   time.Duration
	}{
		{
			action:   "create",
			status:   "pending",
			operator: createdBy,
			role:     "station_attendant",
			remarks:  "创建计费变更单",
			offset:   -24 * time.Hour,
		},
	}

	if status == "to_verify" || status == "verify_fail" || status == "to_review" || status == "completed" || status == "review_fail" {
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "submit_to_verify",
			status:   "to_verify",
			operator: createdBy,
			role:     "station_attendant",
			remarks:  "提交核验",
			offset:   -20 * time.Hour,
		})
	}

	if status == "to_review" || status == "completed" {
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "verify_pass",
			status:   "to_review",
			operator: createdBy,
			role:     "maintenance_engineer",
			remarks:  "核验完成：材料齐全，依据充分，提交复核",
			offset:   -16 * time.Hour,
		})
	}

	if status == "completed" {
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "review_pass",
			status:   "completed",
			operator: createdBy,
			role:     "operation_manager",
			remarks:  "复核通过，归档完成",
			offset:   -8 * time.Hour,
		})
	}

	if status == "verify_fail" {
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "verify_fail",
			status:   "verify_fail",
			operator: createdBy,
			role:     "maintenance_engineer",
			remarks:  "核验失败：缺少必要证据材料",
			offset:   -18 * time.Hour,
		})
	}

	if status == "review_fail" {
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "verify_pass",
			status:   "to_review",
			operator: createdBy,
			role:     "maintenance_engineer",
			remarks:  "核验完成",
			offset:   -15 * time.Hour,
		})
		actions = append(actions, struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			action:   "review_fail",
			status:   "review_fail",
			operator: createdBy,
			role:     "operation_manager",
			remarks:  "复核不通过：调整幅度超过阈值，需补充成本分析",
			offset:   -10 * time.Hour,
		})
	}

	if status == "to_verify" && version >= 2 {
		actions = append(actions, []struct {
			action   string
			status   string
			operator string
			role     string
			remarks  string
			offset   time.Duration
		}{
			{
				action:   "verify_fail",
				status:   "verify_fail",
				operator: createdBy,
				role:     "maintenance_engineer",
				remarks:  "核验失败：证据材料不完整，需补充申请单扫描件",
				offset:   -18 * time.Hour,
			},
			{
				action:   "return_correction",
				status:   "to_verify",
				operator: createdBy,
				role:     "station_attendant",
				remarks:  "退回补正：已补充缺失的申请单扫描件，重新提交核验",
				offset:   -12 * time.Hour,
			},
		}...)
	}

	for _, a := range actions {
		_, err := db.Exec(`
			INSERT INTO audit_trails (
				id, billing_change_id, action, status, operator,
				operator_role, operated_at, remarks
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, a.action, a.status, a.operator,
			a.role, now.Add(a.offset), a.remarks)
		if err != nil {
			return err
		}
	}

	return nil
}

func seedProcessingRecords(db *sql.DB, id, status, createdBy string, maintenanceID, managerID string, version int) error {
	if status == "pending" {
		return nil
	}

	now := time.Now()

	if status == "to_review" || status == "completed" {
		_, err := db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "verify", "to_verify", "to_review",
			maintenanceID, "maintenance_engineer", now.Add(-16*time.Hour),
			"核验完成，证据材料齐全，调整依据充分，提交复核", 1, 3600)
		if err != nil {
			return err
		}
	}

	if status == "completed" {
		_, err := db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "review", "to_review", "completed",
			managerID, "operation_manager", now.Add(-8*time.Hour),
			"复核通过，符合调价政策，同意归档", 1, 7200)
		if err != nil {
			return err
		}
	}

	if status == "verify_fail" {
		_, err := db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "verify_fail", "to_verify", "verify_fail",
			maintenanceID, "maintenance_engineer", now.Add(-18*time.Hour),
			"核验失败：缺少发改委调价文件扫描件，需补充上传", 1, 1800)
		if err != nil {
			return err
		}
	}

	if status == "review_fail" {
		_, err := db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "review_fail", "to_review", "review_fail",
			managerID, "operation_manager", now.Add(-10*time.Hour),
			"复核不通过：调价幅度7.7%超过5%阈值，需提供详细成本分析报告", 1, 5400)
		if err != nil {
			return err
		}
	}

	if status == "to_verify" && version >= 2 {
		_, err := db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "verify_fail", "to_verify", "verify_fail",
			maintenanceID, "maintenance_engineer", now.Add(-18*time.Hour),
			"核验失败：证据材料不完整，需补充申请单扫描件", 1, 1800)
		if err != nil {
			return err
		}
		_, err = db.Exec(`
			INSERT INTO processing_records (
				id, billing_change_id, action, from_status, to_status,
				operator, operator_role, processed_at, comments, version, processing_time_seconds
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, "return_correction", "verify_fail", "to_verify",
			createdBy, "station_attendant", now.Add(-12*time.Hour),
			"退回补正：已补充缺失的申请单扫描件，重新提交核验", 2, 2400)
		if err != nil {
			return err
		}
	}

	return nil
}

func seedAttachments(db *sql.DB, id, status, createdBy string, stationID string) error {
	if status == "pending" {
		return nil
	}

	now := time.Now()
	attachments := []struct {
		fileName     string
		fileType     string
		evidenceType string
		description  string
	}{
		{
			fileName:     "调价申请单.pdf",
			fileType:     "application/pdf",
			evidenceType: "application_form",
			description:  "站点提交的调价申请单",
		},
		{
			fileName:     "设备运行日志.xlsx",
			fileType:     "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			evidenceType: "operation_log",
			description:  "充电桩近30天运行日志",
		},
	}

	if status == "to_verify" || status == "to_review" || status == "completed" || status == "review_fail" {
		attachments = append(attachments, struct {
			fileName     string
			fileType     string
			evidenceType string
			description  string
		}{
			fileName:     "发改委调价文件.pdf",
			fileType:     "application/pdf",
			evidenceType: "official_document",
			description:  "发改委关于电价调整的正式文件",
		})
	}

	for _, att := range attachments {
		_, err := db.Exec(`
			INSERT INTO attachments (
				id, billing_change_id, file_name, file_type, file_size,
				evidence_type, uploaded_by, uploaded_at, description
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, uuid.NewString(), id, att.fileName, att.fileType, 102400+int64(len(att.fileName)*100),
			att.evidenceType, stationID, now.Add(-22*time.Hour), att.description)
		if err != nil {
			return err
		}
	}

	return nil
}

func seedExceptionReasons(db *sql.DB, id, exceptionReason, exceptionCode, status string, maintenanceID, managerID string) error {
	now := time.Now()

	var reportedBy string

	if exceptionCode == "VERIFY_TIMEOUT" || exceptionCode == "MISSING_EVIDENCE" || exceptionCode == "VERSION_CONFLICT_DEMO" || exceptionCode == "EXPIRED_VERSION_CONFLICT" {
		reportedBy = maintenanceID
	} else {
		reportedBy = managerID
	}

	_, err := db.Exec(`
		INSERT INTO exception_reasons (
			id, billing_change_id, exception_type, exception_code, description,
			status, reported_by, reported_at, resolution, is_resolved
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), id, getExceptionType(exceptionCode), exceptionCode,
		exceptionReason, status, reportedBy, now.Add(-2*time.Hour),
		"", 0)
	if err != nil {
		return err
	}

	_, err = db.Exec("UPDATE billing_changes SET is_overdue = 1 WHERE exception_code IN ('VERIFY_TIMEOUT', 'REVIEW_SOON_EXPIRE') AND id = ?", id)
	return err
}

func getExceptionType(code string) string {
	switch code {
	case "MISSING_EVIDENCE":
		return "evidence"
	case "VERIFY_TIMEOUT", "REVIEW_SOON_EXPIRE":
		return "timeout"
	case "REVIEW_REJECTED":
		return "review"
	case "VERSION_CONFLICT_DEMO", "EXPIRED_VERSION_CONFLICT":
		return "version_conflict"
	default:
		return "other"
	}
}
