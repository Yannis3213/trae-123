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

func (s *EnrollmentFormService) getAuditorName() string {
	var name string
	database.DB.QueryRow("SELECT name FROM users WHERE role = 'auditor' LIMIT 1").Scan(&name)
	if name == "" {
		return "讲师运营"
	}
	return name
}

func (s *EnrollmentFormService) getManagerName() string {
	var name string
	database.DB.QueryRow("SELECT name FROM users WHERE role = 'manager' LIMIT 1").Scan(&name)
	if name == "" {
		return "项目经理"
	}
	return name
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
	if user.Role != "registrar" {
		return nil, fmt.Errorf("只有课程顾问可以创建报名单")
	}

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

	form, _ := s.GetByID(id)
	s.saveVersion(form, user.Name)
	s.addAuditLog(id, user.ID, user.Name, "create", "", "draft", "创建报名单")

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Update(id int64, user *model.User, req *model.EnrollmentFormUpdate) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if user.Role != "registrar" {
		return nil, fmt.Errorf("只有课程顾问可以补正报名单")
	}

	if form.Status != "draft" {
		return nil, fmt.Errorf("只有草稿状态可以补正")
	}

	if form.CurrentHandler != user.Name {
		return nil, fmt.Errorf("只有当前处理人可以补正")
	}

	s.saveVersion(form, user.Name)

	isOverdue := s.checkOverdue(req.ExpireDate)

	query := `UPDATE enrollment_forms SET 
		student_name = ?, student_phone = ?, course_name = ?, course_date = ?,
		expire_date = ?, is_overdue = ?, sign_in_status = ?, certificate_status = ?,
		remark = ?, evidence = ?, abnormal_reason = '', version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`

	_, err = database.DB.Exec(query,
		req.StudentName, req.StudentPhone, req.CourseName, req.CourseDate,
		req.ExpireDate, isOverdue, req.SignInStatus, req.CertificateStatus,
		req.Remark, req.Evidence, id,
	)
	if err != nil {
		return nil, err
	}

	remark := "补正更新"
	if req.Remark != "" {
		remark = req.Remark
	}
	s.addAuditLog(id, user.ID, user.Name, "update", "draft", "draft", remark)

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Submit(id int64, user *model.User) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if user.Role != "registrar" {
		return nil, fmt.Errorf("只有课程顾问可以提交审核")
	}

	if form.Status != "draft" {
		return nil, fmt.Errorf("只有草稿状态可以提交")
	}

	if form.CurrentHandler != user.Name {
		return nil, fmt.Errorf("只有当前处理人可以提交")
	}

	s.saveVersion(form, user.Name)

	auditorName := s.getAuditorName()

	query := `UPDATE enrollment_forms SET 
		status = 'pending_review', current_handler = ?, version = version + 1, 
		abnormal_reason = '', updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, auditorName, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "submit", "draft", "pending_review",
		fmt.Sprintf("提交审核，转交%s处理", auditorName))

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Approve(id int64, user *model.User, remark string) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if user.Role != "auditor" {
		return nil, fmt.Errorf("只有讲师运营可以办理报名单")
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以办理")
	}

	if form.CurrentHandler != user.Name {
		return nil, fmt.Errorf("只有当前处理人可以办理")
	}

	s.saveVersion(form, user.Name)

	managerName := s.getManagerName()

	query := `UPDATE enrollment_forms SET 
		current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, managerName, id)
	if err != nil {
		return nil, err
	}

	auditRemark := fmt.Sprintf("办理通过，转交%s复核归档", managerName)
	if remark != "" {
		auditRemark = remark
	}
	s.addAuditLog(id, user.ID, user.Name, "approve", "pending_review", "pending_review", auditRemark)

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Reject(id int64, user *model.User, remark string) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if user.Role != "auditor" {
		return nil, fmt.Errorf("只有讲师运营可以退回补正")
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以退回")
	}

	if form.CurrentHandler != user.Name {
		return nil, fmt.Errorf("只有当前处理人可以退回")
	}

	s.saveVersion(form, user.Name)

	query := `UPDATE enrollment_forms SET 
		status = 'draft', current_handler = ?, abnormal_reason = ?, 
		version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, form.CreatedBy, remark, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "reject", "pending_review", "draft",
		fmt.Sprintf("退回补正：%s", remark))

	return s.GetByID(id)
}

func (s *EnrollmentFormService) Archive(id int64, user *model.User) (*model.EnrollmentForm, error) {
	form, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	if user.Role != "manager" {
		return nil, fmt.Errorf("只有项目经理可以归档")
	}

	if form.Status != "pending_review" {
		return nil, fmt.Errorf("只有待复核状态可以归档")
	}

	if form.CurrentHandler != user.Name {
		return nil, fmt.Errorf("只有当前处理人可以归档")
	}

	s.saveVersion(form, user.Name)

	query := `UPDATE enrollment_forms SET 
		status = 'archived', current_handler = '', version = version + 1, 
		updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, id)
	if err != nil {
		return nil, err
	}

	s.addAuditLog(id, user.ID, user.Name, "archive", "pending_review", "archived", "归档完成")

	return s.GetByID(id)
}

type BatchArchiveResultItem struct {
	ID      int64
	FormNo  string
	Success bool
	Message string
}

type BatchArchiveResult struct {
	Success int
	Failed  int
	Total   int
	Items   []BatchArchiveResultItem
}

func (s *EnrollmentFormService) BatchArchive(ids []int64, user *model.User) (*BatchArchiveResult, error) {
	if user.Role != "manager" {
		return nil, fmt.Errorf("只有项目经理可以批量归档")
	}

	result := &BatchArchiveResult{
		Success: 0,
		Failed:  0,
		Total:   len(ids),
		Items:   []BatchArchiveResultItem{},
	}

	for _, id := range ids {
		form, err := s.GetByID(id)
		if err != nil {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  "",
				Success: false,
				Message: "单据不存在",
			})
			continue
		}

		if form.Status != "pending_review" {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  form.FormNo,
				Success: false,
				Message: "只有待复核状态可以归档",
			})
			continue
		}

		if form.CurrentHandler != user.Name {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  form.FormNo,
				Success: false,
				Message: "只有当前处理人可以归档",
			})
			continue
		}

		s.saveVersion(form, user.Name)

		query := `UPDATE enrollment_forms SET 
			status = 'archived', current_handler = '', version = version + 1, 
			updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`
		_, err = database.DB.Exec(query, id)
		if err != nil {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  form.FormNo,
				Success: false,
				Message: err.Error(),
			})
			continue
		}

		s.addAuditLog(id, user.ID, user.Name, "archive", "pending_review", "archived", "批量归档")

		result.Success++
		result.Items = append(result.Items, BatchArchiveResultItem{
			ID:      id,
			FormNo:  form.FormNo,
			Success: true,
			Message: "归档成功",
		})
	}

	return result, nil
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
