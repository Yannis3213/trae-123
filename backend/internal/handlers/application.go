package handlers

import (
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"park-investment-system/internal/database"
	"park-investment-system/internal/models"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
)

func generateApplicationNo() string {
	now := time.Now()
	return "RZ" + now.Format("2006") + strings.ToUpper(uuid.New().String()[:6])
}

func addAuditTrail(tx *sql.Tx, appID, node, action, fromStatus, toStatus, operator, operatorName, operatorRole, remark, evidence, rejectReason string) error {
	_, err := tx.Exec(`
		INSERT INTO audit_trails (
			id, application_id, node, action, from_status, to_status,
			operator, operator_name, operator_role, remark, evidence, reject_reason
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.New().String(), appID, node, action, fromStatus, toStatus,
		operator, operatorName, operatorRole, remark, evidence, rejectReason)
	return err
}

func scanApplication(rows *sql.Rows) (*models.EnterpriseApplication, error) {
	var app models.EnterpriseApplication
	var actualFinishDate sql.NullTime
	var assignedTo sql.NullString
	var assignedToName sql.NullString
	err := rows.Scan(
		&app.ID, &app.ApplicationNo, &app.EnterpriseName, &app.UnifiedCreditCode,
		&app.LegalPerson, &app.ContactPerson, &app.ContactPhone,
		&app.IndustryCategory, &app.RegisteredCapital, &app.IntendedParkArea,
		&app.LeaseArea, &app.BusinessScope, &app.Status, &app.SubStatus,
		&app.CurrentNode, &app.WarningStatus, &assignedTo, &assignedToName,
		&app.SubmittedBy, &app.SubmittedByName, &app.SubmittedAt,
		&app.ExpectedFinishDate, &actualFinishDate, &app.NodeDeadline,
		&app.IsOverdue, &app.OverdueDays, &app.CreatedAt, &app.UpdatedAt,
	)
	if actualFinishDate.Valid {
		app.ActualFinishDate = &actualFinishDate.Time
	}
	if assignedTo.Valid {
		app.AssignedTo = assignedTo.String
	}
	if assignedToName.Valid {
		app.AssignedToName = assignedToName.String
	}
	return &app, err
}

func getFullApplication(appID string) (*models.EnterpriseApplication, error) {
	var app models.EnterpriseApplication
	var actualFinishDate sql.NullTime
	var assignedTo sql.NullString
	var assignedToName sql.NullString
	err := database.DB.QueryRow(`
		SELECT id, application_no, enterprise_name, unified_credit_code, legal_person,
			contact_person, contact_phone, industry_category, registered_capital,
			intended_park_area, lease_area, business_scope, status, sub_status,
			current_node, warning_status, assigned_to, assigned_to_name,
			submitted_by, submitted_by_name, submitted_at, expected_finish_date,
			actual_finish_date, node_deadline, is_overdue, overdue_days,
			created_at, updated_at
		FROM enterprise_applications
		WHERE id = ?
	`, appID).Scan(
		&app.ID, &app.ApplicationNo, &app.EnterpriseName, &app.UnifiedCreditCode,
		&app.LegalPerson, &app.ContactPerson, &app.ContactPhone,
		&app.IndustryCategory, &app.RegisteredCapital, &app.IntendedParkArea,
		&app.LeaseArea, &app.BusinessScope, &app.Status, &app.SubStatus,
		&app.CurrentNode, &app.WarningStatus, &assignedTo, &assignedToName,
		&app.SubmittedBy, &app.SubmittedByName, &app.SubmittedAt,
		&app.ExpectedFinishDate, &actualFinishDate, &app.NodeDeadline,
		&app.IsOverdue, &app.OverdueDays, &app.CreatedAt, &app.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	if actualFinishDate.Valid {
		app.ActualFinishDate = &actualFinishDate.Time
	}
	if assignedTo.Valid {
		app.AssignedTo = assignedTo.String
	}
	if assignedToName.Valid {
		app.AssignedToName = assignedToName.String
	}

	review, err := getQualificationReview(appID)
	if err != nil {
		log.Printf("Error getting qualification review for %s: %v", appID, err)
	}
	app.QualificationReview = review

	reg, err := getEnterpriseRegistration(appID)
	if err != nil {
		log.Printf("Error getting registration for %s: %v", appID, err)
	}
	app.Registration = reg

	trails, _ := getAuditTrails(appID)
	app.AuditTrails = trails

	attachments, _ := getAttachments(appID)
	app.Attachments = attachments

	return &app, nil
}

func GetApplications(c echo.Context) error {
	var query models.ApplicationQuery
	if err := c.Bind(&query); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	database.UpdateWarningStatus()

	if query.Page <= 0 {
		query.Page = 1
	}
	if query.PageSize <= 0 {
		query.PageSize = 20
	}

	whereClauses := []string{"1=1"}
	args := []interface{}{}

	if query.Keyword != "" {
		whereClauses = append(whereClauses, "(enterprise_name LIKE ? OR application_no LIKE ? OR contact_person LIKE ?)")
		kw := "%" + query.Keyword + "%"
		args = append(args, kw, kw, kw)
	}
	if query.Status != "" {
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, query.Status)
	}
	if query.WarningStatus != "" {
		whereClauses = append(whereClauses, "warning_status = ?")
		args = append(args, query.WarningStatus)
	}
	if query.CurrentNode != "" {
		whereClauses = append(whereClauses, "current_node = ?")
		args = append(args, query.CurrentNode)
	}
	if query.AssignedTo != "" {
		whereClauses = append(whereClauses, "assigned_to = ?")
		args = append(args, query.AssignedTo)
	}
	if query.StartDate != "" {
		whereClauses = append(whereClauses, "DATE(submitted_at) >= ?")
		args = append(args, query.StartDate)
	}
	if query.EndDate != "" {
		whereClauses = append(whereClauses, "DATE(submitted_at) <= ?")
		args = append(args, query.EndDate)
	}

	whereSQL := strings.Join(whereClauses, " AND ")

	countQuery := "SELECT COUNT(*) FROM enterprise_applications WHERE " + whereSQL
	var total int64
	database.DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (query.Page - 1) * query.PageSize
	dataQuery := `
		SELECT id, application_no, enterprise_name, unified_credit_code, legal_person,
			contact_person, contact_phone, industry_category, registered_capital,
			intended_park_area, lease_area, business_scope, status, sub_status,
			current_node, warning_status, assigned_to, assigned_to_name,
			submitted_by, submitted_by_name, submitted_at, expected_finish_date,
			actual_finish_date, node_deadline, is_overdue, overdue_days,
			created_at, updated_at
		FROM enterprise_applications
		WHERE ` + whereSQL + `
		ORDER BY submitted_at DESC
		LIMIT ? OFFSET ?
	`
	args = append(args, query.PageSize, offset)

	rows, err := database.DB.Query(dataQuery, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	var apps []models.EnterpriseApplication
	for rows.Next() {
		app, err := scanApplication(rows)
		if err != nil {
			continue
		}
		apps = append(apps, *app)
	}

	return c.JSON(http.StatusOK, models.PaginatedResponse{
		Total:    total,
		Page:     query.Page,
		PageSize: query.PageSize,
		Data:     apps,
	})
}

func GetApplication(c echo.Context) error {
	id := c.Param("id")

	database.UpdateWarningStatusForApp(id)

	app, err := getFullApplication(id)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}

	return c.JSON(http.StatusOK, app)
}

func getQualificationReview(appID string) (*models.QualificationReview, error) {
	var review models.QualificationReview
	var reviewedAt sql.NullTime
	var reviewedBy, reviewedByName, reviewOpinion, reviewResult, rejectReason sql.NullString
	err := database.DB.QueryRow(`
		SELECT id, application_id, business_license, id_card, proof_of_capital,
			lease_contract, other_materials, review_opinion, review_result,
			reject_reason, reviewed_by, reviewed_by_name, reviewed_at,
			created_at, updated_at
		FROM qualification_reviews
		WHERE application_id = ?
	`, appID).Scan(
		&review.ID, &review.ApplicationID, &review.BusinessLicense, &review.IdCard,
		&review.ProofOfCapital, &review.LeaseContract, &review.OtherMaterials,
		&reviewOpinion, &reviewResult, &rejectReason,
		&reviewedBy, &reviewedByName, &reviewedAt,
		&review.CreatedAt, &review.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if reviewedAt.Valid {
		review.ReviewedAt = &reviewedAt.Time
	}
	if reviewedBy.Valid {
		review.ReviewedBy = reviewedBy.String
	}
	if reviewedByName.Valid {
		review.ReviewedByName = reviewedByName.String
	}
	if reviewOpinion.Valid {
		review.ReviewOpinion = reviewOpinion.String
	}
	if reviewResult.Valid {
		review.ReviewResult = reviewResult.String
	}
	if rejectReason.Valid {
		review.RejectReason = rejectReason.String
	}
	return &review, nil
}

func getEnterpriseRegistration(appID string) (*models.EnterpriseRegistration, error) {
	var reg models.EnterpriseRegistration
	var registrationDate sql.NullTime
	var confirmedAt sql.NullTime
	var confirmedBy sql.NullString
	var confirmedByName sql.NullString
	err := database.DB.QueryRow(`
		SELECT id, application_id, registration_no, registration_date, park_area,
			floor, room_number, confirm_opinion, confirmed_by, confirmed_by_name,
			confirmed_at, is_registered, remarks, created_at, updated_at
		FROM enterprise_registrations
		WHERE application_id = ?
	`, appID).Scan(
		&reg.ID, &reg.ApplicationID, &reg.RegistrationNo, &registrationDate,
		&reg.ParkArea, &reg.Floor, &reg.RoomNumber, &reg.ConfirmOpinion,
		&confirmedBy, &confirmedByName, &confirmedAt,
		&reg.IsRegistered, &reg.Remarks, &reg.CreatedAt, &reg.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if registrationDate.Valid {
		reg.RegistrationDate = registrationDate.Time
	}
	if confirmedAt.Valid {
		reg.ConfirmedAt = &confirmedAt.Time
	}
	if confirmedBy.Valid {
		reg.ConfirmedBy = confirmedBy.String
	}
	if confirmedByName.Valid {
		reg.ConfirmedByName = confirmedByName.String
	}
	return &reg, nil
}

func getAuditTrails(appID string) ([]models.AuditTrail, error) {
	rows, err := database.DB.Query(`
		SELECT id, application_id, node, action, from_status, to_status,
			operator, operator_name, operator_role, remark, evidence,
			reject_reason, created_at
		FROM audit_trails
		WHERE application_id = ?
		ORDER BY created_at DESC
	`, appID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var trails []models.AuditTrail
	for rows.Next() {
		var t models.AuditTrail
		rows.Scan(
			&t.ID, &t.ApplicationID, &t.Node, &t.Action, &t.FromStatus, &t.ToStatus,
			&t.Operator, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.Evidence,
			&t.RejectReason, &t.CreatedAt,
		)
		trails = append(trails, t)
	}
	return trails, nil
}

func getAttachments(appID string) ([]models.Attachment, error) {
	rows, err := database.DB.Query(`
		SELECT id, application_id, file_name, file_type, file_size,
			uploaded_by, uploaded_by_name, uploaded_at
		FROM attachments
		WHERE application_id = ?
		ORDER BY uploaded_at DESC
	`, appID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var attachments []models.Attachment
	for rows.Next() {
		var a models.Attachment
		rows.Scan(
			&a.ID, &a.ApplicationID, &a.FileName, &a.FileType, &a.FileSize,
			&a.UploadedBy, &a.UploadedByName, &a.UploadedAt,
		)
		attachments = append(attachments, a)
	}
	return attachments, nil
}

func CreateApplication(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var app models.EnterpriseApplication
	if err := c.Bind(&app); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误: " + err.Error()})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	appID := uuid.New().String()
	appNo := generateApplicationNo()
	now := time.Now()
	expectedFinish := now.AddDate(0, 0, 15)
	nodeDeadline := now.AddDate(0, 0, 7)

	_, err = tx.Exec(`
		INSERT INTO enterprise_applications (
			id, application_no, enterprise_name, unified_credit_code, legal_person,
			contact_person, contact_phone, industry_category, registered_capital,
			intended_park_area, lease_area, business_scope, status, sub_status,
			current_node, warning_status, submitted_by, submitted_by_name,
			submitted_at, expected_finish_date, node_deadline
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		appID, appNo, app.EnterpriseName, app.UnifiedCreditCode, app.LegalPerson,
		app.ContactPerson, app.ContactPhone, app.IndustryCategory, app.RegisteredCapital,
		app.IntendedParkArea, app.LeaseArea, app.BusinessScope,
		models.StatusPending, models.SubStatusToAssign, models.NodeApply, models.WarningNormal,
		userID, userName, now, expectedFinish, nodeDeadline,
	)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建失败: " + err.Error()})
	}

	_, err = tx.Exec(`
		INSERT INTO qualification_reviews (id, application_id, business_license, id_card, proof_of_capital, lease_contract, other_materials, created_at, updated_at)
		VALUES (?, ?, '待提交', '待提交', '待提交', '待提交', '待提交', datetime('now'), datetime('now'))
	`, uuid.New().String(), appID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建审核记录失败"})
	}

	_, err = tx.Exec(`
		INSERT INTO enterprise_registrations (id, application_id, registration_no, park_area, floor, room_number, confirm_opinion, remarks, is_registered, created_at, updated_at)
		VALUES (?, ?, '', '', '', '', '', '', 0, datetime('now'), datetime('now'))
	`, uuid.New().String(), appID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建登记记录失败"})
	}

	err = addAuditTrail(tx, appID, models.NodeApply, "提交入驻申请", "", models.StatusPending,
		userID, userName, userRole, "企业提交入驻申请", "申请资料已提交", "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(appID)

	fullApp, err := getFullApplication(appID)
	if err != nil {
		return c.JSON(http.StatusCreated, map[string]string{
			"id":            appID,
			"applicationNo": appNo,
			"message":       "创建成功",
		})
	}
	return c.JSON(http.StatusCreated, fullApp)
}

type AssignRequest struct {
	ApplicationIDs []string `json:"applicationIds"`
	AssignedTo     string   `json:"assignedTo"`
	AssignedToName string   `json:"assignedToName"`
	Remark         string   `json:"remark"`
}

func AssignApplications(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req AssignRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	if len(req.ApplicationIDs) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请选择要分派的记录"})
	}

	var results []models.BatchOperationResult

	for _, appID := range req.ApplicationIDs {
		tx, err := database.DB.Begin()
		result := models.BatchOperationResult{
			ID:            uuid.New().String(),
			ApplicationID: appID,
			Success:       false,
		}

		var appNo, entName, oldStatus, oldSubStatus string
		err = tx.QueryRow(`
			SELECT application_no, enterprise_name, status, sub_status
			FROM enterprise_applications WHERE id = ?
		`, appID).Scan(&appNo, &entName, &oldStatus, &oldSubStatus)
		if err != nil {
			result.Message = "记录不存在"
			results = append(results, result)
			tx.Rollback()
			continue
		}

		result.ApplicationNo = appNo
		result.EnterpriseName = entName

		if oldStatus != models.StatusPending || oldSubStatus != models.SubStatusToAssign {
			result.Message = fmt.Sprintf("状态不允许分派，当前状态: %s/%s", oldStatus, oldSubStatus)
			results = append(results, result)
			tx.Rollback()
			continue
		}

		_, err = tx.Exec(`
			UPDATE enterprise_applications
			SET status = ?, sub_status = ?, assigned_to = ?, assigned_to_name = ?,
				node_deadline = ?, updated_at = ?
			WHERE id = ?
		`, models.StatusAssigned, models.SubStatusAssigned, req.AssignedTo, req.AssignedToName,
			time.Now().AddDate(0, 0, 7), time.Now(), appID)
		if err != nil {
			result.Message = "更新失败: " + err.Error()
			results = append(results, result)
			tx.Rollback()
			continue
		}

		err = addAuditTrail(tx, appID, models.NodeApply, "分派任务", oldStatus, models.StatusAssigned,
			userID, userName, userRole, req.Remark, "月底集中处理批次分派", "")
		if err != nil {
			result.Message = "审计记录失败"
			results = append(results, result)
			tx.Rollback()
			continue
		}

		tx.Commit()
		database.UpdateWarningStatusForApp(appID)
		result.Success = true
		result.Message = "分派成功"
		results = append(results, result)
	}

	return c.JSON(http.StatusOK, results)
}

type TransferRequest struct {
	ApplicationID  string `json:"applicationId"`
	AssignedTo     string `json:"assignedTo"`
	AssignedToName string `json:"assignedToName"`
	Remark         string `json:"remark"`
	Evidence       string `json:"evidence"`
}

func TransferApplication(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req TransferRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if !((oldStatus == models.StatusAssigned && oldSubStatus == models.SubStatusAssigned) ||
		(oldStatus == models.StatusProcessing && oldSubStatus == models.SubStatusTransferred)) {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许转办，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, assigned_to = ?, assigned_to_name = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusProcessing, models.SubStatusTransferred, req.AssignedTo, req.AssignedToName, time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "转办失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, models.NodeApply, "转办", oldStatus, models.StatusProcessing,
		userID, userName, userRole, req.Remark, req.Evidence, "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type VisitRequest struct {
	ApplicationID string `json:"applicationId"`
	Remark        string `json:"remark"`
	Evidence      string `json:"evidence"`
}

func MarkVisited(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req VisitRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if !((oldStatus == models.StatusAssigned && oldSubStatus == models.SubStatusAssigned) ||
		(oldStatus == models.StatusProcessing && oldSubStatus == models.SubStatusTransferred)) {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许回访，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusProcessing, models.SubStatusVisited, time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, models.NodeApply, "完成回访", oldStatus, models.StatusProcessing,
		userID, userName, userRole, req.Remark, req.Evidence, "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type SubmitReviewRequest struct {
	ApplicationID  string `json:"applicationId"`
	BusinessLicense  string `json:"businessLicense"`
	IdCard           string `json:"idCard"`
	ProofOfCapital   string `json:"proofOfCapital"`
	LeaseContract    string `json:"leaseContract"`
	OtherMaterials   string `json:"otherMaterials"`
	Remark           string `json:"remark"`
	Evidence         string `json:"evidence"`
}

func SubmitForReview(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req SubmitReviewRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if oldStatus != models.StatusProcessing || oldSubStatus != models.SubStatusVisited {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许提交审核，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	_, err = tx.Exec(`
		UPDATE qualification_reviews
		SET business_license = ?, id_card = ?, proof_of_capital = ?,
			lease_contract = ?, other_materials = ?, updated_at = ?
		WHERE application_id = ?
	`, req.BusinessLicense, req.IdCard, req.ProofOfCapital,
		req.LeaseContract, req.OtherMaterials, time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新审核资料失败"})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, current_node = ?,
			node_deadline = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusReviewing, models.SubStatusReviewing, models.NodeReview,
		time.Now().AddDate(0, 0, 5), time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新状态失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, models.NodeReview, "提交审核", oldStatus, models.StatusReviewing,
		userID, userName, userRole, req.Remark, req.Evidence, "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type ReviewRequest struct {
	ApplicationID string `json:"applicationId"`
	ReviewOpinion string `json:"reviewOpinion"`
	ReviewResult  string `json:"reviewResult"`
	RejectReason  string `json:"rejectReason"`
	Evidence      string `json:"evidence"`
}

func ReviewApplication(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req ReviewRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if oldStatus != models.StatusReviewing || oldSubStatus != models.SubStatusReviewing {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许审核，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	now := time.Now()
	var newStatus, newSubStatus, newNode string
	var action string

	if req.ReviewResult == "approved" {
		newStatus = models.StatusRegistering
		newSubStatus = models.SubStatusToConfirm
		newNode = models.NodeRegister
		action = "审核通过"
	} else {
		newStatus = models.StatusRejected
		newSubStatus = models.SubStatusRejected
		newNode = models.NodeReview
		action = "退回"
	}

	_, err = tx.Exec(`
		UPDATE qualification_reviews
		SET review_opinion = ?, review_result = ?, reject_reason = ?,
			reviewed_by = ?, reviewed_by_name = ?, reviewed_at = ?, updated_at = ?
		WHERE application_id = ?
	`, req.ReviewOpinion, req.ReviewResult, req.RejectReason,
		userID, userName, now, now, req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新审核结果失败"})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, current_node = ?,
			node_deadline = ?, updated_at = ?
		WHERE id = ?
	`, newStatus, newSubStatus, newNode,
		time.Now().AddDate(0, 0, 3), now, req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新状态失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, newNode, action, oldStatus, newStatus,
		userID, userName, userRole, req.ReviewOpinion, req.Evidence, req.RejectReason)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type ConfirmRequest struct {
	ApplicationID  string `json:"applicationId"`
	RegistrationNo string `json:"registrationNo"`
	ParkArea       string `json:"parkArea"`
	Floor          string `json:"floor"`
	RoomNumber     string `json:"roomNumber"`
	ConfirmOpinion string `json:"confirmOpinion"`
	Remarks        string `json:"remarks"`
	Evidence       string `json:"evidence"`
}

func ConfirmRegistration(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req ConfirmRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if oldStatus != models.StatusRegistering || oldSubStatus != models.SubStatusToConfirm {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许确认登记，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	now := time.Now()

	_, err = tx.Exec(`
		UPDATE enterprise_registrations
		SET registration_no = ?, registration_date = ?, park_area = ?,
			floor = ?, room_number = ?, confirm_opinion = ?,
			confirmed_by = ?, confirmed_by_name = ?, confirmed_at = ?,
			is_registered = 1, remarks = ?, updated_at = ?
		WHERE application_id = ?
	`, req.RegistrationNo, now, req.ParkArea, req.Floor, req.RoomNumber,
		req.ConfirmOpinion, userID, userName, now, req.Remarks, now, req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新登记信息失败"})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, current_node = ?,
			actual_finish_date = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusCompleted, models.SubStatusConfirmed, models.NodeCompleted,
		now, now, req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新状态失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, models.NodeCompleted, "确认完成", oldStatus, models.StatusCompleted,
		userID, userName, userRole, req.ConfirmOpinion, req.Evidence, "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type RejectRequest struct {
	ApplicationID string `json:"applicationId"`
	RejectReason  string `json:"rejectReason"`
	Node          string `json:"node"`
	Remark        string `json:"remark"`
	Evidence      string `json:"evidence"`
}

func RejectApplication(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req RejectRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if !((oldStatus == models.StatusReviewing && oldSubStatus == models.SubStatusReviewing) ||
		(oldStatus == models.StatusRegistering && oldSubStatus == models.SubStatusToConfirm)) {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许退回，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	node := req.Node
	if node == "" {
		node = models.NodeReview
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, current_node = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusRejected, models.SubStatusRejected, node, time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新状态失败"})
	}

	_, err = tx.Exec(`
		UPDATE qualification_reviews
		SET review_result = 'rejected', reject_reason = ?,
			reviewed_by = ?, reviewed_by_name = ?, reviewed_at = ?, updated_at = ?
		WHERE application_id = ?
	`, req.RejectReason, userID, userName, time.Now(), time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新审核记录失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, node, "退回", oldStatus, models.StatusRejected,
		userID, userName, userRole, req.Remark, req.Evidence, req.RejectReason)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

type ReapplyRequest struct {
	ApplicationID string `json:"applicationId"`
	Remark        string `json:"remark"`
	Evidence      string `json:"evidence"`
}

func ReapplyApplication(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req ReapplyRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus, oldSubStatus string
	err = tx.QueryRow("SELECT status, sub_status FROM enterprise_applications WHERE id = ?", req.ApplicationID).Scan(&oldStatus, &oldSubStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	if oldStatus != models.StatusRejected || oldSubStatus != models.SubStatusRejected {
		tx.Rollback()
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态不允许重新提交，当前状态: %s/%s", oldStatus, oldSubStatus),
		})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET status = ?, sub_status = ?, current_node = ?,
			node_deadline = ?, updated_at = ?
		WHERE id = ?
	`, models.StatusProcessing, models.SubStatusVisited, models.NodeApply,
		time.Now().AddDate(0, 0, 7), time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新状态失败"})
	}

	_, err = tx.Exec(`
		UPDATE qualification_reviews
		SET review_result = NULL, reject_reason = NULL,
			reviewed_by = NULL, reviewed_by_name = NULL, reviewed_at = NULL,
			updated_at = ?
		WHERE application_id = ?
	`, time.Now(), req.ApplicationID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "重置审核记录失败"})
	}

	err = addAuditTrail(tx, req.ApplicationID, models.NodeApply, "补正重新提交", oldStatus, models.StatusProcessing,
		userID, userName, userRole, req.Remark, req.Evidence, "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()
	database.UpdateWarningStatusForApp(req.ApplicationID)

	fullApp, err := getFullApplication(req.ApplicationID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询更新后数据失败"})
	}

	return c.JSON(http.StatusOK, fullApp)
}

func GetStatistics(c echo.Context) error {
	database.UpdateWarningStatus()

	var stats models.Statistics

	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications").Scan(&stats.TotalCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE status IN (?, ?)",
		models.StatusPending, models.StatusAssigned).Scan(&stats.PendingCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE status = ?",
		models.StatusReviewing).Scan(&stats.ReviewingCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE status = ?",
		models.StatusRegistering).Scan(&stats.RegisteringCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE status = ?",
		models.StatusCompleted).Scan(&stats.CompletedCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE status = ?",
		models.StatusRejected).Scan(&stats.RejectedCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE warning_status = ? AND status NOT IN (?, ?)",
		models.WarningNormal, models.StatusCompleted, models.StatusRejected).Scan(&stats.NormalCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE warning_status = ?",
		models.WarningNearing).Scan(&stats.NearingDeadlineCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications WHERE warning_status = ?",
		models.WarningOverdue).Scan(&stats.OverdueCount)

	return c.JSON(http.StatusOK, stats)
}

func GetAuditTrails(c echo.Context) error {
	appID := c.Param("id")
	trails, err := getAuditTrails(appID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	return c.JSON(http.StatusOK, trails)
}

func GetApplicationByNode(c echo.Context) error {
	node := c.Param("node")

	database.UpdateWarningStatus()

	var query models.ApplicationQuery
	if err := c.Bind(&query); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	if query.Page <= 0 {
		query.Page = 1
	}
	if query.PageSize <= 0 {
		query.PageSize = 50
	}

	userRole, _ := c.Get("userRole").(string)
	userID, _ := c.Get("userID").(string)

	whereClauses := []string{"current_node = ?"}
	args := []interface{}{node}

	if userRole == models.RoleCommissioner {
		whereClauses = append(whereClauses, "(assigned_to = ? OR submitted_by = ?)")
		args = append(args, userID, userID)
	}

	if query.Keyword != "" {
		whereClauses = append(whereClauses, "(enterprise_name LIKE ? OR application_no LIKE ?)")
		kw := "%" + query.Keyword + "%"
		args = append(args, kw, kw)
	}
	if query.Status != "" {
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, query.Status)
	}
	if query.WarningStatus != "" {
		whereClauses = append(whereClauses, "warning_status = ?")
		args = append(args, query.WarningStatus)
	}

	whereSQL := strings.Join(whereClauses, " AND ")

	countQuery := "SELECT COUNT(*) FROM enterprise_applications WHERE " + whereSQL
	var total int64
	database.DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (query.Page - 1) * query.PageSize
	dataQuery := `
		SELECT id, application_no, enterprise_name, unified_credit_code, legal_person,
			contact_person, contact_phone, industry_category, registered_capital,
			intended_park_area, lease_area, business_scope, status, sub_status,
			current_node, warning_status, assigned_to, assigned_to_name,
			submitted_by, submitted_by_name, submitted_at, expected_finish_date,
			actual_finish_date, node_deadline, is_overdue, overdue_days,
			created_at, updated_at
		FROM enterprise_applications
		WHERE ` + whereSQL + `
		ORDER BY 
			CASE warning_status 
				WHEN 'overdue' THEN 1 
				WHEN 'nearing' THEN 2 
				ELSE 3 
			END,
			submitted_at DESC
		LIMIT ? OFFSET ?
	`
	args = append(args, query.PageSize, offset)

	rows, err := database.DB.Query(dataQuery, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败: " + err.Error()})
	}
	defer rows.Close()

	var apps []models.EnterpriseApplication
	for rows.Next() {
		app, err := scanApplication(rows)
		if err != nil {
			continue
		}
		apps = append(apps, *app)
	}

	return c.JSON(http.StatusOK, models.PaginatedResponse{
		Total:    total,
		Page:     query.Page,
		PageSize: query.PageSize,
		Data:     apps,
	})
}

type BatchSubmitReviewRequest struct {
	ApplicationIDs []string `json:"applicationIds"`
	Remark         string   `json:"remark"`
}

func BatchSubmitForReview(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var req BatchSubmitReviewRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	if len(req.ApplicationIDs) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请选择要提交的记录"})
	}

	var results []models.BatchOperationResult

	for _, appID := range req.ApplicationIDs {
		tx, err := database.DB.Begin()
		result := models.BatchOperationResult{
			ID:            uuid.New().String(),
			ApplicationID: appID,
			Success:       false,
		}

		var appNo, entName, oldStatus, oldSubStatus string
		err = tx.QueryRow(`
			SELECT application_no, enterprise_name, status, sub_status
			FROM enterprise_applications WHERE id = ?
		`, appID).Scan(&appNo, &entName, &oldStatus, &oldSubStatus)
		if err != nil {
			result.Message = "记录不存在"
			results = append(results, result)
			tx.Rollback()
			continue
		}

		result.ApplicationNo = appNo
		result.EnterpriseName = entName

		if oldStatus != models.StatusProcessing || oldSubStatus != models.SubStatusVisited {
			result.Message = fmt.Sprintf("状态不允许提交审核，当前状态: %s/%s", oldStatus, oldSubStatus)
			results = append(results, result)
			tx.Rollback()
			continue
		}

		_, err = tx.Exec(`
			UPDATE enterprise_applications
			SET status = ?, sub_status = ?, current_node = ?,
				node_deadline = ?, updated_at = ?
			WHERE id = ?
		`, models.StatusReviewing, models.SubStatusReviewing, models.NodeReview,
			time.Now().AddDate(0, 0, 5), time.Now(), appID)
		if err != nil {
			result.Message = "更新失败: " + err.Error()
			results = append(results, result)
			tx.Rollback()
			continue
		}

		err = addAuditTrail(tx, appID, models.NodeReview, "批量提交审核", oldStatus, models.StatusReviewing,
			userID, userName, userRole, req.Remark, "月底集中批量处理", "")
		if err != nil {
			result.Message = "审计记录失败"
			results = append(results, result)
			tx.Rollback()
			continue
		}

		tx.Commit()
		database.UpdateWarningStatusForApp(appID)
		result.Success = true
		result.Message = "提交成功"
		results = append(results, result)
	}

	return c.JSON(http.StatusOK, results)
}

func UpdateApplication(c echo.Context) error {
	id := c.Param("id")
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	var app models.EnterpriseApplication
	if err := c.Bind(&app); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务开始失败"})
	}

	var oldStatus string
	err = tx.QueryRow("SELECT status FROM enterprise_applications WHERE id = ?", id).Scan(&oldStatus)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusNotFound, map[string]string{"error": "记录不存在"})
	}

	_, err = tx.Exec(`
		UPDATE enterprise_applications
		SET enterprise_name = ?, unified_credit_code = ?, legal_person = ?,
			contact_person = ?, contact_phone = ?, industry_category = ?,
			registered_capital = ?, intended_park_area = ?, lease_area = ?,
			business_scope = ?, updated_at = ?
		WHERE id = ?
	`, app.EnterpriseName, app.UnifiedCreditCode, app.LegalPerson,
		app.ContactPerson, app.ContactPhone, app.IndustryCategory,
		app.RegisteredCapital, app.IntendedParkArea, app.LeaseArea,
		app.BusinessScope, time.Now(), id)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新失败"})
	}

	err = addAuditTrail(tx, id, models.NodeApply, "修改申请信息", oldStatus, oldStatus,
		userID, userName, userRole, "修改企业入驻单基本信息", "修改记录", "")
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录失败"})
	}

	tx.Commit()

	return c.JSON(http.StatusOK, map[string]string{"message": "更新成功"})
}
