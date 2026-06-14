package handlers

import (
	"database/sql"
	"fmt"
	"strconv"
	"time"

	"backend/database"
	"backend/models"

	"github.com/gofiber/fiber/v2"
)

func GetForms(c *fiber.Ctx) error {
	statusGroup := c.Query("status_group")
	status := c.Query("status")
	overdue := c.Query("overdue")
	search := c.Query("search")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 20
	}

	query := "SELECT id, form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, version, return_reason, created_by, created_at, updated_at FROM witness_sampling_forms WHERE 1=1"
	countQuery := "SELECT COUNT(*) FROM witness_sampling_forms WHERE 1=1"
	args := []interface{}{}

	if statusGroup != "" {
		var statuses []string
		switch statusGroup {
		case "draft":
			statuses = []string{"draft", "returned"}
		case "pending":
			statuses = []string{"pending_supervisor", "pending_reviewer"}
		case "archived":
			statuses = []string{"archived"}
		}
		if len(statuses) > 0 {
			placeholders := ""
			for i, s := range statuses {
				if i > 0 {
					placeholders += ","
				}
				placeholders += "?"
				args = append(args, s)
			}
			query += " AND status IN (" + placeholders + ")"
			countQuery += " AND status IN (" + placeholders + ")"
		}
	} else if status != "" {
		query += " AND status = ?"
		countQuery += " AND status = ?"
		args = append(args, status)
	}

	if search != "" {
		query += " AND (form_no LIKE ? OR project_name LIKE ?)"
		countQuery += " AND (form_no LIKE ? OR project_name LIKE ?)"
		args = append(args, "%"+search+"%", "%"+search+"%")
	}

	if overdue != "" {
		today := time.Now().Format("2006-01-02")
		switch overdue {
		case "overdue":
			query += " AND deadline < ?"
			countQuery += " AND deadline < ?"
			args = append(args, today)
		case "approaching":
			threeDaysLater := time.Now().Add(3 * 24 * time.Hour).Format("2006-01-02")
			query += " AND deadline >= ? AND deadline <= ?"
			countQuery += " AND deadline >= ? AND deadline <= ?"
			args = append(args, today, threeDaysLater)
		case "normal":
			threeDaysLater := time.Now().Add(3 * 24 * time.Hour).Format("2006-01-02")
			query += " AND deadline > ?"
			countQuery += " AND deadline > ?"
			args = append(args, threeDaysLater)
		}
	}

	var total int
	countArgs := make([]interface{}, len(args))
	copy(countArgs, args)
	err := database.DB.QueryRow(countQuery, countArgs...).Scan(&total)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "查询失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	offset := (page - 1) * pageSize
	query += " ORDER BY updated_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "查询失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer rows.Close()

	forms := []models.WitnessSamplingForm{}
	for rows.Next() {
		var f models.WitnessSamplingForm
		err := rows.Scan(
			&f.ID, &f.FormNo, &f.ProjectName, &f.SamplingLocation, &f.SamplingDate,
			&f.MaterialName, &f.MaterialSpec, &f.SampleQuantity, &f.SampleUnit,
			&f.Deadline, &f.Status, &f.CurrentHandlerRole, &f.CurrentHandlerID,
			&f.Version, &f.ReturnReason, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "数据解析失败",
				Code:  "INTERNAL_ERROR",
			})
		}
		f.OverdueLevel = models.CalculateOverdueLevel(f.Deadline)
		f.CurrentHandlerName = getHandlerName(f.CurrentHandlerID)
		f.OverdueResponsible = models.GetOverdueResponsible(f)
		forms = append(forms, f)
	}

	stats := calculateFormStats()

	return c.JSON(models.FormListResponse{
		List:  forms,
		Total: total,
		Stats: stats,
	})
}

func GetFormStats(c *fiber.Ctx) error {
	stats := calculateFormStats()

	today := time.Now().Format("2006-01-02")
	var overdueCount int
	database.DB.QueryRow("SELECT COUNT(*) FROM witness_sampling_forms WHERE deadline < ? AND status NOT IN ('archived')", today).Scan(&overdueCount)

	return c.JSON(models.FormStatsResponse{
		Draft:        stats.Draft,
		Pending:      stats.Pending,
		Archived:     stats.Archived,
		OverdueCount: overdueCount,
	})
}

func calculateFormStats() models.FormStats {
	var draft, pending, archived int

	database.DB.QueryRow("SELECT COUNT(*) FROM witness_sampling_forms WHERE status IN ('draft', 'returned')").Scan(&draft)
	database.DB.QueryRow("SELECT COUNT(*) FROM witness_sampling_forms WHERE status IN ('pending_supervisor', 'pending_reviewer')").Scan(&pending)
	database.DB.QueryRow("SELECT COUNT(*) FROM witness_sampling_forms WHERE status = 'archived'").Scan(&archived)

	return models.FormStats{
		Draft:    draft,
		Pending:  pending,
		Archived: archived,
	}
}

func GetForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var f models.WitnessSamplingForm
	err = database.DB.QueryRow(
		"SELECT id, form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, version, return_reason, created_by, created_at, updated_at FROM witness_sampling_forms WHERE id = ?",
		id,
	).Scan(
		&f.ID, &f.FormNo, &f.ProjectName, &f.SamplingLocation, &f.SamplingDate,
		&f.MaterialName, &f.MaterialSpec, &f.SampleQuantity, &f.SampleUnit,
		&f.Deadline, &f.Status, &f.CurrentHandlerRole, &f.CurrentHandlerID,
		&f.Version, &f.ReturnReason, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt,
	)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	f.OverdueLevel = models.CalculateOverdueLevel(f.Deadline)

	detail := models.FormDetail{
		WitnessSamplingForm:  f,
		MaterialWitnesses:    []models.MaterialWitness{},
		TestingRegistrations: []models.TestingRegistration{},
		ReportRecoveries:     []models.ReportRecovery{},
		ProcessingRecords:    []models.ProcessingRecord{},
	}
	detail.CurrentHandlerName = getHandlerName(f.CurrentHandlerID)
	detail.OverdueResponsible = models.GetOverdueResponsible(f)

	mwRows, err := database.DB.Query(
		"SELECT id, form_id, witness_method, witness_result, witness_person, witness_date, description, created_at FROM material_witnesses WHERE form_id = ? ORDER BY id",
		id,
	)
	if err == nil {
		defer mwRows.Close()
		for mwRows.Next() {
			var mw models.MaterialWitness
			mwRows.Scan(&mw.ID, &mw.FormID, &mw.WitnessMethod, &mw.WitnessResult, &mw.WitnessPerson, &mw.WitnessDate, &mw.Description, &mw.CreatedAt)
			detail.MaterialWitnesses = append(detail.MaterialWitnesses, mw)
		}
	}

	trRows, err := database.DB.Query(
		"SELECT id, form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description, created_at FROM testing_registrations WHERE form_id = ? ORDER BY id",
		id,
	)
	if err == nil {
		defer trRows.Close()
		for trRows.Next() {
			var tr models.TestingRegistration
			trRows.Scan(&tr.ID, &tr.FormID, &tr.TestItem, &tr.TestStandard, &tr.TestInstitution, &tr.SentDate, &tr.ExpectedReturnDate, &tr.SampleCondition, &tr.Description, &tr.CreatedAt)
			detail.TestingRegistrations = append(detail.TestingRegistrations, tr)
		}
	}

	rrRows, err := database.DB.Query(
		"SELECT id, form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description, created_at FROM report_recoveries WHERE form_id = ? ORDER BY id",
		id,
	)
	if err == nil {
		defer rrRows.Close()
		for rrRows.Next() {
			var rr models.ReportRecovery
			rrRows.Scan(&rr.ID, &rr.FormID, &rr.ReportNo, &rr.ReportDate, &rr.TestResult, &rr.Conclusion, &rr.Receiver, &rr.ReceiveDate, &rr.Description, &rr.CreatedAt)
			detail.ReportRecoveries = append(detail.ReportRecoveries, rr)
		}
	}

	prRows, err := database.DB.Query(
		"SELECT id, form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion, created_at FROM processing_records WHERE form_id = ? ORDER BY id DESC",
		id,
	)
	if err == nil {
		defer prRows.Close()
		for prRows.Next() {
			var pr models.ProcessingRecord
			prRows.Scan(&pr.ID, &pr.FormID, &pr.Action, &pr.FromStatus, &pr.ToStatus, &pr.OperatorID, &pr.OperatorName, &pr.OperatorRole, &pr.Opinion, &pr.CreatedAt)
			detail.ProcessingRecords = append(detail.ProcessingRecords, pr)
		}
	}

	return c.JSON(detail)
}

func generateFormNo() (string, error) {
	today := time.Now().Format("20060102")
	prefix := "JQCY-" + today + "-"

	var maxSeq sql.NullInt64
	err := database.DB.QueryRow(
		"SELECT MAX(CAST(SUBSTR(form_no, ?, 4) AS INTEGER)) FROM witness_sampling_forms WHERE form_no LIKE ?",
		len(prefix)+1, prefix+"%",
	).Scan(&maxSeq)

	seq := 1
	if err == nil && maxSeq.Valid {
		seq = int(maxSeq.Int64) + 1
	}

	return fmt.Sprintf("%s%04d", prefix, seq), nil
}

func CreateForm(c *fiber.Ctx) error {
	var req models.CreateFormRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	if req.ProjectName == "" || req.SamplingLocation == "" || req.SamplingDate == "" ||
		req.MaterialName == "" || req.SampleQuantity == "" || req.Deadline == "" {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "缺少必填字段",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)

	formNo, err := generateFormNo()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "生成单号失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'registrar', ?, ?, CURRENT_TIMESTAMP)`,
		formNo, req.ProjectName, req.SamplingLocation, req.SamplingDate,
		req.MaterialName, req.MaterialSpec, req.SampleQuantity, req.SampleUnit,
		req.Deadline, userID, userID,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "创建见证取样单失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	formID, _ := result.LastInsertId()

	for _, mw := range req.MaterialWitnesses {
		_, err = tx.Exec(
			"INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
			formID, mw.WitnessMethod, mw.WitnessResult, mw.WitnessPerson, mw.WitnessDate, mw.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存材料见证信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	for _, tr := range req.TestingRegistrations {
		_, err = tx.Exec(
			"INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			formID, tr.TestItem, tr.TestStandard, tr.TestInstitution, tr.SentDate, tr.ExpectedReturnDate, tr.SampleCondition, tr.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存送检登记信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	for _, rr := range req.ReportRecoveries {
		_, err = tx.Exec(
			"INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			formID, rr.ReportNo, rr.ReportDate, rr.TestResult, rr.Conclusion, rr.Receiver, rr.ReceiveDate, rr.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存报告回收信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"id":      formID,
		"form_no": formNo,
	})
}

func UpdateForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var req models.UpdateFormRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	var currentStatus string
	var currentVersion int
	err = database.DB.QueryRow("SELECT status, version FROM witness_sampling_forms WHERE id = ?", id).Scan(&currentStatus, &currentVersion)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if currentStatus != "draft" && currentStatus != "returned" {
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "只有草稿或已退回状态的见证取样单才能编辑",
			Code:  "STATUS_CONFLICT",
		})
	}

	if req.Version != currentVersion {
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "数据已被他人修改，请刷新后重试",
			Code:  "VERSION_CONFLICT",
		})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		`UPDATE witness_sampling_forms SET project_name=?, sampling_location=?, sampling_date=?, material_name=?, material_spec=?, sample_quantity=?, sample_unit=?, deadline=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		req.ProjectName, req.SamplingLocation, req.SamplingDate,
		req.MaterialName, req.MaterialSpec, req.SampleQuantity, req.SampleUnit,
		req.Deadline, id,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "更新见证取样单失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec("DELETE FROM material_witnesses WHERE form_id = ?", id)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "清理旧数据失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec("DELETE FROM testing_registrations WHERE form_id = ?", id)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "清理旧数据失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec("DELETE FROM report_recoveries WHERE form_id = ?", id)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "清理旧数据失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	for _, mw := range req.MaterialWitnesses {
		_, err = tx.Exec(
			"INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
			id, mw.WitnessMethod, mw.WitnessResult, mw.WitnessPerson, mw.WitnessDate, mw.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存材料见证信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	for _, tr := range req.TestingRegistrations {
		_, err = tx.Exec(
			"INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			id, tr.TestItem, tr.TestStandard, tr.TestInstitution, tr.SentDate, tr.ExpectedReturnDate, tr.SampleCondition, tr.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存送检登记信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	for _, rr := range req.ReportRecoveries {
		_, err = tx.Exec(
			"INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			id, rr.ReportNo, rr.ReportDate, rr.TestResult, rr.Conclusion, rr.Receiver, rr.ReceiveDate, rr.Description,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "保存报告回收信息失败",
				Code:  "INTERNAL_ERROR",
			})
		}
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	return c.JSON(fiber.Map{"message": "更新成功"})
}

func DeleteForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var status string
	err = database.DB.QueryRow("SELECT status FROM witness_sampling_forms WHERE id = ?", id).Scan(&status)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if status != "draft" {
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "只有草稿状态的见证取样单才能删除",
			Code:  "STATUS_CONFLICT",
		})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	tx.Exec("DELETE FROM material_witnesses WHERE form_id = ?", id)
	tx.Exec("DELETE FROM testing_registrations WHERE form_id = ?", id)
	tx.Exec("DELETE FROM report_recoveries WHERE form_id = ?", id)
	tx.Exec("DELETE FROM processing_records WHERE form_id = ?", id)
	tx.Exec("DELETE FROM audit_logs WHERE form_id = ?", id)
	_, err = tx.Exec("DELETE FROM witness_sampling_forms WHERE id = ?", id)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "删除失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	return c.JSON(fiber.Map{"message": "删除成功"})
}

func SubmitForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var req models.StatusActionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)
	userRole := c.Locals("userRole").(string)
	userName := c.Locals("displayName").(string)

	var form models.WitnessSamplingForm
	err = database.DB.QueryRow(
		"SELECT id, status, version, deadline FROM witness_sampling_forms WHERE id = ?", id,
	).Scan(&form.ID, &form.Status, &form.Version, &form.Deadline)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if userRole != "registrar" {
		createAuditLog(id, "submit", form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前角色无权执行此操作",
			Code:  "ROLE_DENIED",
		})
	}

	if form.Status != "draft" && form.Status != "returned" {
		createAuditLog(id, "submit", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status),
			Code:  "STATUS_CONFLICT",
		})
	}

	if req.Version != form.Version {
		createAuditLog(id, "submit", form.Status, form.Status, userID, userName, userRole, "", "数据已被他人修改，请刷新后重试")
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "数据已被他人修改，请刷新后重试",
			Code:  "VERSION_CONFLICT",
		})
	}

	missingMsgs := []string{}
	var mwCount, trCount, rrCount int
	database.DB.QueryRow("SELECT COUNT(*) FROM material_witnesses WHERE form_id = ?", id).Scan(&mwCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM testing_registrations WHERE form_id = ?", id).Scan(&trCount)
	database.DB.QueryRow("SELECT COUNT(*) FROM report_recoveries WHERE form_id = ?", id).Scan(&rrCount)

	if mwCount == 0 {
		missingMsgs = append(missingMsgs, "缺少材料见证信息")
	}
	if trCount == 0 {
		missingMsgs = append(missingMsgs, "缺少送检登记信息")
	}
	if rrCount == 0 {
		missingMsgs = append(missingMsgs, "缺少报告回收信息")
	}
	if len(missingMsgs) > 0 {
		msg := ""
		for i, m := range missingMsgs {
			if i > 0 {
				msg += "；"
			}
			msg += m
		}
		createAuditLog(id, "submit", form.Status, form.Status, userID, userName, userRole, "", msg)
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: msg,
			Code:  "MISSING_EVIDENCE",
		})
	}

	beforeStatus := form.Status
	afterStatus := "pending_supervisor"
	supervisorID := getHandlerUserID("supervisor")

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		"UPDATE witness_sampling_forms SET status=?, current_handler_role='supervisor', current_handler_id=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		afterStatus, supervisorID, id,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "更新状态失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec(
		"INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', ?, ?, ?, ?, ?, ?)",
		id, beforeStatus, afterStatus, userID, userName, userRole, req.Opinion,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "创建处理记录失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	createAuditLog(id, "submit", beforeStatus, afterStatus, userID, userName, userRole, "提交审核", "")

	return c.JSON(fiber.Map{"message": "提交成功"})
}

func ProcessForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var req models.StatusActionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)
	userRole := c.Locals("userRole").(string)
	userName := c.Locals("displayName").(string)

	var form models.WitnessSamplingForm
	err = database.DB.QueryRow(
		"SELECT id, status, version, current_handler_id FROM witness_sampling_forms WHERE id = ?", id,
	).Scan(&form.ID, &form.Status, &form.Version, &form.CurrentHandlerID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if userRole != "supervisor" {
		createAuditLog(id, "process", form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前角色无权执行此操作",
			Code:  "ROLE_DENIED",
		})
	}

	if form.CurrentHandlerID != 0 && form.CurrentHandlerID != userID {
		createAuditLog(id, "process", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("当前处理人不是您，当前处理人ID: %d", form.CurrentHandlerID))
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前处理人不是您，无法执行此操作",
			Code:  "HANDLER_MISMATCH",
		})
	}

	if form.Status != "pending_supervisor" {
		createAuditLog(id, "process", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status),
			Code:  "STATUS_CONFLICT",
		})
	}

	if req.Version != form.Version {
		createAuditLog(id, "process", form.Status, form.Status, userID, userName, userRole, "", "数据已被他人修改，请刷新后重试")
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "数据已被他人修改，请刷新后重试",
			Code:  "VERSION_CONFLICT",
		})
	}

	beforeStatus := form.Status
	afterStatus := "pending_reviewer"
	reviewerID := getHandlerUserID("reviewer")

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		"UPDATE witness_sampling_forms SET status=?, current_handler_role='reviewer', current_handler_id=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		afterStatus, reviewerID, id,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "更新状态失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec(
		"INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'process', ?, ?, ?, ?, ?, ?)",
		id, beforeStatus, afterStatus, userID, userName, userRole, req.Opinion,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "创建处理记录失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	createAuditLog(id, "process", beforeStatus, afterStatus, userID, userName, userRole, "审核通过", "")

	return c.JSON(fiber.Map{"message": "审核通过"})
}

func ReviewForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var req models.StatusActionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)
	userRole := c.Locals("userRole").(string)
	userName := c.Locals("displayName").(string)

	var form models.WitnessSamplingForm
	err = database.DB.QueryRow(
		"SELECT id, status, version, current_handler_id FROM witness_sampling_forms WHERE id = ?", id,
	).Scan(&form.ID, &form.Status, &form.Version, &form.CurrentHandlerID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if userRole != "reviewer" {
		createAuditLog(id, "review", form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前角色无权执行此操作",
			Code:  "ROLE_DENIED",
		})
	}

	if form.CurrentHandlerID != 0 && form.CurrentHandlerID != userID {
		createAuditLog(id, "review", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("当前处理人不是您，当前处理人ID: %d", form.CurrentHandlerID))
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前处理人不是您，无法执行此操作",
			Code:  "HANDLER_MISMATCH",
		})
	}

	if form.Status != "pending_reviewer" {
		createAuditLog(id, "review", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status),
			Code:  "STATUS_CONFLICT",
		})
	}

	if req.Version != form.Version {
		createAuditLog(id, "review", form.Status, form.Status, userID, userName, userRole, "", "数据已被他人修改，请刷新后重试")
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "数据已被他人修改，请刷新后重试",
			Code:  "VERSION_CONFLICT",
		})
	}

	beforeStatus := form.Status
	afterStatus := "archived"

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		"UPDATE witness_sampling_forms SET status=?, current_handler_role='', current_handler_id=0, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		afterStatus, id,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "更新状态失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec(
		"INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'review', ?, ?, ?, ?, ?, ?)",
		id, beforeStatus, afterStatus, userID, userName, userRole, req.Opinion,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "创建处理记录失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	createAuditLog(id, "review", beforeStatus, afterStatus, userID, userName, userRole, "复核通过，已归档", "")

	return c.JSON(fiber.Map{"message": "复核通过，已归档"})
}

func ReturnForm(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的ID",
			Code:  "BAD_REQUEST",
		})
	}

	var req models.StatusActionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)
	userRole := c.Locals("userRole").(string)
	userName := c.Locals("displayName").(string)

	var form models.WitnessSamplingForm
	err = database.DB.QueryRow(
		"SELECT id, status, version, current_handler_id FROM witness_sampling_forms WHERE id = ?", id,
	).Scan(&form.ID, &form.Status, &form.Version, &form.CurrentHandlerID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(models.ErrorResponse{
			Error: "见证取样单不存在",
			Code:  "NOT_FOUND",
		})
	}

	if (form.Status == "pending_supervisor" && userRole != "supervisor") ||
		(form.Status == "pending_reviewer" && userRole != "reviewer") ||
		(form.Status != "pending_supervisor" && form.Status != "pending_reviewer") {
		if userRole != "supervisor" && userRole != "reviewer" {
			createAuditLog(id, "return", form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
			return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
				Error: "当前角色无权执行此操作",
				Code:  "ROLE_DENIED",
			})
		}
		if form.Status != "pending_supervisor" && form.Status != "pending_reviewer" {
			createAuditLog(id, "return", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
			return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
				Error: fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status),
				Code:  "STATUS_CONFLICT",
			})
		}
		if (form.Status == "pending_supervisor" && userRole != "supervisor") ||
			(form.Status == "pending_reviewer" && userRole != "reviewer") {
			createAuditLog(id, "return", form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
			return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
				Error: "当前角色无权执行此操作",
				Code:  "ROLE_DENIED",
			})
		}
	}

	if form.CurrentHandlerID != 0 && form.CurrentHandlerID != userID {
		createAuditLog(id, "return", form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("当前处理人不是您，当前处理人ID: %d", form.CurrentHandlerID))
		return c.Status(fiber.StatusForbidden).JSON(models.ErrorResponse{
			Error: "当前处理人不是您，无法执行此操作",
			Code:  "HANDLER_MISMATCH",
		})
	}

	if req.Version != form.Version {
		createAuditLog(id, "return", form.Status, form.Status, userID, userName, userRole, "", "数据已被他人修改，请刷新后重试")
		return c.Status(fiber.StatusConflict).JSON(models.ErrorResponse{
			Error: "数据已被他人修改，请刷新后重试",
			Code:  "VERSION_CONFLICT",
		})
	}

	beforeStatus := form.Status
	afterStatus := "returned"
	creatorID := getFormCreatorID(id)

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "数据库事务启动失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		"UPDATE witness_sampling_forms SET status=?, current_handler_role='registrar', current_handler_id=?, return_reason=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		afterStatus, creatorID, req.ReturnReason, id,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "更新状态失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	_, err = tx.Exec(
		"INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'return', ?, ?, ?, ?, ?, ?)",
		id, beforeStatus, afterStatus, userID, userName, userRole, req.ReturnReason,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "创建处理记录失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	if err = tx.Commit(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "提交事务失败",
			Code:  "INTERNAL_ERROR",
		})
	}

	createAuditLog(id, "return", beforeStatus, afterStatus, userID, userName, userRole, fmt.Sprintf("退回原因: %s", req.ReturnReason), "")

	return c.JSON(fiber.Map{"message": "已退回"})
}

func createAuditLog(formID int64, action, beforeStatus, afterStatus string, operatorID int64, operatorName, operatorRole, detail, failureReason string) {
	database.DB.Exec(
		"INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		formID, action, beforeStatus, afterStatus, operatorID, operatorName, operatorRole, detail, failureReason,
	)
}

func getHandlerUserID(role string) int64 {
	var userID int64
	err := database.DB.QueryRow("SELECT id FROM users WHERE role = ? LIMIT 1", role).Scan(&userID)
	if err != nil {
		return 0
	}
	return userID
}

func getHandlerName(userID int64) string {
	if userID == 0 {
		return ""
	}
	var name string
	err := database.DB.QueryRow("SELECT display_name FROM users WHERE id = ?", userID).Scan(&name)
	if err != nil {
		return ""
	}
	return name
}

func getFormCreatorID(formID int64) int64 {
	var creatorID int64
	err := database.DB.QueryRow("SELECT created_by FROM witness_sampling_forms WHERE id = ?", formID).Scan(&creatorID)
	if err != nil {
		return 0
	}
	return creatorID
}
