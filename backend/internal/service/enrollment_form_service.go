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

func (s *EnrollmentFormService) getUserByRole(role string) *model.User {
	var user model.User
	query := `SELECT id, username, password, role, name, created_at FROM users WHERE role = ? LIMIT 1`
	err := database.DB.QueryRow(query, role).Scan(
		&user.ID, &user.Username, &user.Password, &user.Role, &user.Name, &user.CreatedAt,
	)
	if err != nil {
		return nil
	}
	return &user
}

func (s *EnrollmentFormService) GetList(role string, currentUserName string, status string, groupType string, page int, pageSize int) (*model.FormListResponse, error) {
	query := `SELECT id, form_no, student_name, student_phone, course_name, course_date, status, 
		current_handler, version, created_by, created_at, updated_at, expire_date, is_overdue,
		sign_in_status, certificate_status, remark, evidence, abnormal_reason 
		FROM enrollment_forms WHERE 1=1`
	var args []interface{}

	if role == "registrar" {
		query += " AND (status = 'draft' AND current_handler = ? OR status = 'archived')"
		args = append(args, currentUserName)
	} else if role == "auditor" {
		query += " AND (status = 'pending_review' AND current_handler = ? OR status = 'archived')"
		args = append(args, currentUserName)
	} else if role == "manager" {
		query += " AND (status = 'pending_review' AND current_handler = ? OR status = 'archived')"
		args = append(args, currentUserName)
	}

	if status != "" && status != "all" {
		query += " AND status = ?"
		args = append(args, status)
	}

	if groupType == "expiring_soon" {
		if role != "" {
			query += " AND current_handler = ?"
			args = append(args, currentUserName)
		}
		query += " AND status = 'pending_review' AND is_overdue = 0"
	} else if groupType == "overdue" {
		if role != "" {
			query += " AND current_handler = ?"
			args = append(args, currentUserName)
		}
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

	if role == "registrar" {
		countQuery += " AND (status = 'draft' AND current_handler = ? OR status = 'archived')"
		countArgs = append(countArgs, currentUserName)
	} else if role == "auditor" {
		countQuery += " AND (status = 'pending_review' AND current_handler = ? OR status = 'archived')"
		countArgs = append(countArgs, currentUserName)
	} else if role == "manager" {
		countQuery += " AND (status = 'pending_review' AND current_handler = ? OR status = 'archived')"
		countArgs = append(countArgs, currentUserName)
	}

	if status != "" && status != "all" {
		countQuery += " AND status = ?"
		countArgs = append(countArgs, status)
	}
	if groupType == "expiring_soon" {
		if role != "" {
			countQuery += " AND current_handler = ?"
			countArgs = append(countArgs, currentUserName)
		}
		countQuery += " AND status = 'pending_review' AND is_overdue = 0"
	} else if groupType == "overdue" {
		if role != "" {
			countQuery += " AND current_handler = ?"
			countArgs = append(countArgs, currentUserName)
		}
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

	studentName := form.StudentName
	if req.StudentName != "" {
		studentName = req.StudentName
	}
	studentPhone := form.StudentPhone
	if req.StudentPhone != "" {
		studentPhone = req.StudentPhone
	}
	courseName := form.CourseName
	if req.CourseName != "" {
		courseName = req.CourseName
	}
	courseDate := form.CourseDate
	if req.CourseDate != "" {
		courseDate = req.CourseDate
	}
	expireDate := form.ExpireDate
	if req.ExpireDate != "" {
		expireDate = req.ExpireDate
	}
	signInStatus := form.SignInStatus
	if req.SignInStatus != "" {
		signInStatus = req.SignInStatus
	}
	certificateStatus := form.CertificateStatus
	if req.CertificateStatus != "" {
		certificateStatus = req.CertificateStatus
	}
	remark := form.Remark
	if req.Remark != "" {
		remark = req.Remark
	}
	evidence := form.Evidence
	if req.Evidence != "" {
		evidence = req.Evidence
	}

	hasValidUpdate := false
	if req.StudentName != "" && req.StudentName != form.StudentName {
		hasValidUpdate = true
	}
	if req.StudentPhone != "" && req.StudentPhone != form.StudentPhone {
		hasValidUpdate = true
	}
	if req.CourseName != "" && req.CourseName != form.CourseName {
		hasValidUpdate = true
	}
	if req.CourseDate != "" && req.CourseDate != form.CourseDate {
		hasValidUpdate = true
	}
	if req.ExpireDate != "" && req.ExpireDate != form.ExpireDate {
		hasValidUpdate = true
	}
	if req.SignInStatus != "" && req.SignInStatus != form.SignInStatus {
		hasValidUpdate = true
	}
	if req.CertificateStatus != "" && req.CertificateStatus != form.CertificateStatus {
		hasValidUpdate = true
	}
	if req.Remark != "" && req.Remark != form.Remark {
		hasValidUpdate = true
	}
	if req.Evidence != "" && req.Evidence != form.Evidence {
		hasValidUpdate = true
	}
	if req.AbnormalReason != "" {
		hasValidUpdate = true
	}

	isOverdue := s.checkOverdue(expireDate)
	abnormalReason := form.AbnormalReason
	if hasValidUpdate {
		abnormalReason = ""
	}

	updateQuery := `UPDATE enrollment_forms SET 
		student_name = ?, student_phone = ?, course_name = ?, course_date = ?,
		expire_date = ?, is_overdue = ?, sign_in_status = ?, certificate_status = ?,
		remark = ?, evidence = ?, abnormal_reason = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`

	_, err = database.DB.Exec(updateQuery,
		studentName, studentPhone, courseName, courseDate,
		expireDate, isOverdue, signInStatus, certificateStatus,
		remark, evidence, abnormalReason, id,
	)
	if err != nil {
		return nil, err
	}

	updatedForm, _ := s.GetByID(id)
	s.saveVersion(updatedForm, user.Name)

	auditRemark := "补正更新"
	if remark != "" {
		auditRemark = remark
	}
	if hasValidUpdate {
		auditRemark = "补正更新（已清空异常原因）"
		if remark != "" {
			auditRemark = remark
		}
	}
	s.addAuditLog(id, user.ID, user.Name, "update", "draft", "draft", auditRemark)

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

	auditorName := s.getAuditorName()

	query := `UPDATE enrollment_forms SET 
		status = 'pending_review', current_handler = ?, version = version + 1, 
		abnormal_reason = '', updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, auditorName, id)
	if err != nil {
		return nil, err
	}

	updatedForm, _ := s.GetByID(id)
	s.saveVersion(updatedForm, user.Name)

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

	managerName := s.getManagerName()

	query := `UPDATE enrollment_forms SET 
		current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, managerName, id)
	if err != nil {
		return nil, err
	}

	updatedForm, _ := s.GetByID(id)
	s.saveVersion(updatedForm, user.Name)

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

	query := `UPDATE enrollment_forms SET 
		status = 'draft', current_handler = ?, abnormal_reason = ?, 
		version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, form.CreatedBy, remark, id)
	if err != nil {
		return nil, err
	}

	updatedForm, _ := s.GetByID(id)
	s.saveVersion(updatedForm, user.Name)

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

	query := `UPDATE enrollment_forms SET 
		status = 'archived', current_handler = '', version = version + 1, 
		updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`
	_, err = database.DB.Exec(query, id)
	if err != nil {
		return nil, err
	}

	updatedForm, _ := s.GetByID(id)
	s.saveVersion(updatedForm, user.Name)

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

		updatedForm, _ := s.GetByID(id)
		s.saveVersion(updatedForm, user.Name)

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

func (s *EnrollmentFormService) GetStatistics(role string, currentUserName string) (*model.StatisticsResponse, error) {
	var stats model.StatisticsResponse

	baseQuery := "SELECT COUNT(*) FROM enrollment_forms WHERE 1=1"
	var handlerCond string
	if role == "registrar" {
		handlerCond = fmt.Sprintf(" AND (status = 'draft' AND current_handler = '%s' OR status = 'archived')", currentUserName)
	} else if role == "auditor" {
		handlerCond = fmt.Sprintf(" AND (status = 'pending_review' AND current_handler = '%s' OR status = 'archived')", currentUserName)
	} else if role == "manager" {
		handlerCond = fmt.Sprintf(" AND (status = 'pending_review' AND current_handler = '%s' OR status = 'archived')", currentUserName)
	}

	database.DB.QueryRow(baseQuery + handlerCond + " AND status = 'draft'").Scan(&stats.DraftCount)
	database.DB.QueryRow(baseQuery + handlerCond + " AND status = 'pending_review'").Scan(&stats.PendingReviewCount)
	database.DB.QueryRow(baseQuery + handlerCond + " AND status = 'archived'").Scan(&stats.ArchivedCount)

	overdueQuery := baseQuery + " AND status = 'pending_review' AND is_overdue = 1"
	if role != "" {
		overdueQuery += fmt.Sprintf(" AND current_handler = '%s'", currentUserName)
	}
	database.DB.QueryRow(overdueQuery).Scan(&stats.OverdueCount)

	expiringSoonQuery := baseQuery + " AND status = 'pending_review' AND is_overdue = 0 AND expire_date != ''"
	if role != "" {
		expiringSoonQuery += fmt.Sprintf(" AND current_handler = '%s'", currentUserName)
	}
	database.DB.QueryRow(expiringSoonQuery).Scan(&stats.ExpiringSoonCount)

	return &stats, nil
}

func (s *EnrollmentFormService) saveVersion(form *model.EnrollmentForm, createdBy string) error {
	snapshotJSON, _ := json.Marshal(form)
	query := `INSERT INTO form_versions (form_id, version, snapshot_json, created_by, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`
	_, err := database.DB.Exec(query, form.ID, form.Version, string(snapshotJSON), createdBy)
	return err
}

func (s *EnrollmentFormService) addAuditLog(formID int64, operatorID int64, operatorName string, action string, oldStatus string, newStatus string, remark string) error {
	query := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at) 
		VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
	_, err := database.DB.Exec(query, formID, operatorID, operatorName, action, oldStatus, newStatus, remark)
	return err
}

func ParseID(idStr string) (int64, error) {
	return strconv.ParseInt(strings.TrimSpace(idStr), 10, 64)
}
