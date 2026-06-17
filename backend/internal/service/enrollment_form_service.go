package service

import (
	"crypto/rand"
	"encoding/json"
	"fmt"
	"math/big"
	"strconv"
	"strings"
	"time"

	"training-enrollment-backend/internal/database"
	"training-enrollment-backend/internal/model"
)

type EnrollmentFormService struct{}

func NewEnrollmentFormService() *EnrollmentFormService {
	return &EnrollmentFormService{}
}

func (s *EnrollmentFormService) generateFormNo() string {
	now := time.Now()
	n, _ := rand.Int(rand.Reader, big.NewInt(10000))
	return fmt.Sprintf("BM%s%04d", now.Format("20060102"), n.Int64())
}

func (s *EnrollmentFormService) checkOverdue(expireDate string) bool {
	if expireDate == "" {
		return false
	}
	expire, err := time.Parse("2006-01-02", expireDate)
	if err != nil {
		return false
	}
	return time.Now().After(expire)
}

func (s *EnrollmentFormService) isExpiringSoon(expireDate string) bool {
	if expireDate == "" {
		return false
	}
	expire, err := time.Parse("2006-01-02", expireDate)
	if err != nil {
		return false
	}
	diff := time.Until(expire)
	return diff > 0 && diff <= 7*24*time.Hour
}

func (s *EnrollmentFormService) GetList(role string, status string, groupType string, page int, pageSize int) (*model.FormListResponse, error) {
	query := `SELECT id, form_no, student_name, student_phone, course_name, course_date, status, 
		current_handler, version, created_by, created_at, updated_at, expire_date, is_overdue,
		sign_in_status, certificate_status, remark, evidence, abnormal_reason 
		FROM enrollment_forms WHERE 1=1`
	var args []interface{}

	if status != "" && status != "all" {
		query += " AND status = ?"
		args = append(args, status)
	}

	if groupType == "expiring_soon" {
		query += " AND status = 'pending_review' AND is_overdue = 0"
	} else if groupType == "overdue" {
		query += " AND status = 'pending_review' AND is_overdue = 1"
	}

	query += " ORDER BY created_at DESC"

	if page > 0 && pageSize > 0 {
		query += " LIMIT ? OFFSET ?"
		args = append(args, pageSize, (page-1)*pageSize)
	}

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var forms []model.EnrollmentForm
	for rows.Next() {
		var form model.EnrollmentForm
		err := rows.Scan(
			&form.ID, &form.FormNo, &form.StudentName, &form.StudentPhone,
			&form.CourseName, &form.CourseDate, &form.Status, &form.CurrentHandler,
			&form.Version, &form.CreatedBy, &form.CreatedAt, &form.UpdatedAt,
			&form.ExpireDate, &form.IsOverdue, &form.SignInStatus, &form.CertificateStatus,
			&form.Remark, &form.Evidence, &form.AbnormalReason,
		)
		if err != nil {
			return nil, err
		}
		forms = append(forms, form)
	}

	countQuery := `SELECT COUNT(*) FROM enrollment_forms WHERE 1=1`
	countArgs := []interface{}{}
	if status != "" && status != "all" {
		countQuery += " AND status = ?"
		countArgs = append(countArgs, status)
	}
	if groupType == "expiring_soon" {
		countQuery += " AND status = 'pending_review' AND is_overdue = 0"
	} else if groupType == "overdue" {
		countQuery += " AND status = 'pending_review' AND is_overdue = 1"
	}

	var total int
	database.DB.QueryRow(countQuery, countArgs...).Scan(&total)

	return &model.FormListResponse{
		List:  forms,
		Total: total,
	}, nil
}

func (s *EnrollmentFormService) GetByID(id int64) (*model.EnrollmentForm, error) {
	var form model.EnrollmentForm
	query := `SELECT id, form_no, student_name, student_phone, course_name, course_date, status, 
		current_handler, version, created_by, created_at, updated_at, expire_date, is_overdue,
		sign_in_status, certificate_status, remark, evidence, abnormal_reason 
		FROM enrollment_forms WHERE id = ?`
	err := database.DB.QueryRow(query, id).Scan(
		&form.ID, &form.FormNo, &form.StudentName, &form.StudentPhone,
		&form.CourseName, &form.CourseDate, &form.Status, &form.CurrentHandler,
		&form.Version, &form.CreatedBy, &form.CreatedAt, &form.UpdatedAt,
		&form.ExpireDate, &form.IsOverdue, &form.SignInStatus, &form.CertificateStatus,
		&form.Remark, &form.Evidence, &form.AbnormalReason,
	)
	if err != nil {
		return nil, err
	}
	return &form, nil
}

func (s *EnrollmentFormService) Create(user *model.User, req *model.EnrollmentFormCreate) (*model.EnrollmentForm, error) {
	formNo := s.generateFormNo()
	isOverdue := s.checkOverdue(req.ExpireDate)

	query := `INSERT INTO enrollment_forms 
		(form_no, student_name, student_phone, course_name, course_date, status, 
		 current_handler, version, created_by, expire_date, is_overdue, 
		 sign_in_status, certificate_status, remark, evidence)
		VALUES (?, ?, ?, ?, ?, 'draft', ?, 1, ?, ?, ?, ?, ?, ?, ?)`

	result, err := database.DB.Exec(query,
		formNo, req.StudentName, req.StudentPhone, req.CourseName, req.CourseDate,
		user.Name, user.Name, req.ExpireDate, isOverdue,
		req.SignInStatus, req.CertificateStatus, req.Remark, req.Evidence,
	)
	if err != nil {
		return nil, err
	}

	id, _ := result.LastInsertId()
	return s.GetByID(id)
}

func (s *EnrollmentFormService) Update(id int64, user *model.User, req *model.EnrollmentFormUpdate) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if form.Status != "draft" {
		return nil, fmt.Errorf("只有草稿状态可以编辑")
	}

	isOverdue := s.checkOverdue(req.ExpireDate)

	query := `UPDATE enrollment_forms SET 
		student_name = ?, student_phone = ?, course_name = ?, course_date = ?,
		expire_date = ?, is_overdue = ?, sign_in_status = ?, certificate_status = ?,
		remark = ?, evidence = ?, abnormal_reason = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`

	_, err = database.DB.Exec(query,
		req.StudentName, req.StudentPhone, req.CourseName, req.CourseDate,
		req.ExpireDate, isOverdue, req.SignInStatus, req.CertificateStatus,
		req.Remark, req.Evidence, req.AbnormalReason, id,
	)
	if err != nil {
		return nil, err
	}

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Submit(id int64, user *model.User) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if form.Status != "draft" {
		return nil, fmt.Errorf("只有草稿状态可以提交")
	}

	s.saveVersion(form, user.Name)

	query := `UPDATE enrollment_forms SET 
		status = 'pending_review', current_handler = '张经理', version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "submit", "draft", "pending_review", "提交审核")

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Approve(id int64, user *model.User, remark string) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以审核通过")
	}

	query := `UPDATE enrollment_forms SET 
		status = 'pending_review', current_handler = '张经理', updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "approve", "pending_review", "pending_review", remark)

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Reject(id int64, user *model.User, remark string) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以退回")
	}

	query := `UPDATE enrollment_forms SET 
		status = 'draft', current_handler = ?, abnormal_reason = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, form.CreatedBy, remark, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "reject", "pending_review", "draft", remark)

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Archive(id int64, user *model.User) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以归档")
	}

	query := `UPDATE enrollment_forms SET 
		status = 'archived', current_handler = '', updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "archive", "pending_review", "archived", "归档完成")

	return s.GetByID(id)
}

func (s *EnrollmentFormService) BatchArchive(ids []int64, user *model.User) (int, error) {
	count := 0
	for _, id := range ids {
		form, err := s.GetByID(id)
		if err != nil {
			continue
		}
		if form.Status != "pending_review" {
			continue
		}

		query := `UPDATE enrollment_forms SET 
			status = 'archived', current_handler = '', updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`
		_, err = database.DB.Exec(query, id)
		if err != nil {
			continue
		}

		s.addAuditLog(id, user.ID, user.Name, "archive", "pending_review", "archived", "批量归档")
		count++
	}
	return count, nil
}

func (s *EnrollmentFormService) GetAuditLogs(formID int64) ([]model.AuditLog, error) {
	query := `SELECT id, form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at 
		FROM audit_logs WHERE form_id = ? ORDER BY created_at DESC`
	rows, err := database.DB.Query(query, formID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var logs []model.AuditLog
	for rows.Next() {
		var log model.AuditLog
		err := rows.Scan(&log.ID, &log.FormID, &log.OperatorID, &log.OperatorName,
			&log.Action, &log.OldStatus, &log.NewStatus, &log.Remark, &log.CreatedAt)
		if err != nil {
			return nil, err
		}
		logs = append(logs, log)
	}
	return logs, nil
}

func (s *EnrollmentFormService) GetStatistics() (*model.StatisticsResponse, error) {
	var stats model.StatisticsResponse

	database.DB.QueryRow("SELECT COUNT(*) FROM enrollment_forms WHERE status = 'draft'").Scan(&stats.DraftCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enrollment_forms WHERE status = 'pending_review'").Scan(&stats.PendingReviewCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enrollment_forms WHERE status = 'archived'").Scan(&stats.ArchivedCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enrollment_forms WHERE status = 'pending_review' AND is_overdue = 1").Scan(&stats.OverdueCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enrollment_forms WHERE status = 'pending_review' AND is_overdue = 0 AND expire_date != ''").Scan(&stats.ExpiringSoonCount)

	return &stats, nil
}

func (s *EnrollmentFormService) saveVersion(form *model.EnrollmentForm, createdBy string) error {
	snapshotJSON, _ := json.Marshal(form)
	query := `INSERT INTO form_versions (form_id, version, snapshot_json, created_by) VALUES (?, ?, ?, ?)`
	_, err := database.DB.Exec(query, form.ID, form.Version, string(snapshotJSON), createdBy)
	return err
}

func (s *EnrollmentFormService) addAuditLog(formID int64, operatorID int64, operatorName string, action string, oldStatus string, newStatus string, remark string) error {
	query := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark) 
		VALUES (?, ?, ?, ?, ?, ?, ?)`
	_, err := database.DB.Exec(query, formID, operatorID, operatorName, action, oldStatus, newStatus, remark)
	return err
}

func ParseID(idStr string) (int64, error) {
	return strconv.ParseInt(strings.TrimSpace(idStr), 10, 64)
}
