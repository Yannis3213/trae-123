package handlers

import (
	"net/http"
	"strconv"
	"time"

	"library-il-system/internal/db"
	"library-il-system/internal/middleware"
	"library-il-system/internal/models"

	"github.com/labstack/echo/v4"
)

func addProcessRecordWithPhase(appID, operatorID int64, operatorName, action, fromStatus, toStatus, fromPhase, toPhase, remark string) {
	db.GetDB().Exec(`
		INSERT INTO process_records (
			application_id, operator_id, action,
			from_status, to_status, from_phase, to_phase,
			remark, created_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, appID, operatorID, action, fromStatus, toStatus, fromPhase, toPhase, remark, time.Now())
}

func addAuditNote(appID, operatorID int64, operatorName, noteType, content string) {
	db.GetDB().Exec(`
		INSERT INTO audit_notes (application_id, operator_id, note_type, content)
		VALUES (?, ?, ?, ?)
	`, appID, operatorID, noteType, content)
}

func checkReadOnly(app *models.Application) error {
	if app.IsArchived || app.FlowPhase == "archived" {
		return echo.NewHTTPError(http.StatusBadRequest, "已归档的申请不可操作，仅可追加审计备注")
	}
	if app.FlowPhase == "reviewed" {
		return echo.NewHTTPError(http.StatusBadRequest, "已复核的申请不可回退，请先与复核负责人确认")
	}
	return nil
}

func SubmitApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	if userRole == "registrar" && app.CreatedBy != userID {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "只能提交自己创建的申请"})
	}
	if app.FlowPhase != "draft" && app.FlowPhase != "correction" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前流程阶段不允许提交"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "pending_receive"
	toPhase := "submitted"

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			status = ?, flow_phase = ?,
			submitted_at = ?,
			correction_note = CASE WHEN flow_phase = 'correction' THEN '' ELSE correction_note END,
			exception_reason = CASE WHEN flow_phase = 'correction' THEN '' ELSE exception_reason END,
			updated_at = ?
		WHERE id = ?
	`, toStatus, toPhase, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "提交失败"})
	}

	remark := "提交互借申请"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecordWithPhase(id, userID, userName, "submit", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "submit", remark)

	return GetApplication(c)
}

func ReturnForCorrection(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "supervisor" && userRole != "reviewer" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	if app.Status != "pending_receive" && app.Status != "exception" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前主状态不允许退回补正"})
	}
	if app.FlowPhase != "submitted" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前流程阶段不允许退回补正"})
	}

	var req models.ActionRequest
	c.Bind(&req)
	if req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请填写退回原因"})
	}

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "pending_receive"
	toPhase := "correction"

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			status = ?, flow_phase = ?, correction_note = ?,
			supervisor_id = ?, updated_at = ?
		WHERE id = ?
	`, toStatus, toPhase, req.Reason, userID, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "退回失败"})
	}

	remark := "退回补正: " + req.Reason
	addProcessRecordWithPhase(id, userID, userName, "return_for_correction", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "return_for_correction", remark)

	return GetApplication(c)
}

func ApproveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "supervisor" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	if app.FlowPhase != "submitted" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前流程阶段不允许审核"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			supervisor_id = ?, approved_at = ?, updated_at = ?
		WHERE id = ?
	`, userID, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审核失败"})
	}

	remark := "审核通过，等待对方馆发货"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecordWithPhase(id, userID, userName, "approve", fromStatus, fromStatus, fromPhase, fromPhase, remark)
	addAuditNote(id, userID, userName, "approve", remark)

	return GetApplication(c)
}

func ReceiveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "supervisor" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	if app.Status != "pending_receive" && app.Status != "exception" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前主状态不允许签收"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "received"
	toPhase := fromPhase

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			status = ?,
			supervisor_id = ?, received_at = ?,
			exception_reason = '',
			is_overdue = 0,
			updated_at = ?
		WHERE id = ?
	`, toStatus, userID, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "签收失败"})
	}

	remark := "签收完成，资料已收到"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecordWithPhase(id, userID, userName, "receive", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "receive", remark)

	return GetApplication(c)
}

func MarkException(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "supervisor" && userRole != "reviewer" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if err := checkReadOnly(app); err != nil {
		return err
	}

	if app.Status != "pending_receive" && app.Status != "received" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前主状态不允许标记异常"})
	}

	var req models.ActionRequest
	c.Bind(&req)
	if req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请填写异常原因"})
	}

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "exception"
	toPhase := fromPhase

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			status = ?, exception_reason = ?,
			supervisor_id = ?, updated_at = ?
		WHERE id = ?
	`, toStatus, req.Reason, userID, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "标记失败"})
	}

	remark := "异常回传: " + req.Reason
	addProcessRecordWithPhase(id, userID, userName, "mark_exception", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "exception", remark)

	return GetApplication(c)
}

func ReviewApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "reviewer" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if app.IsArchived || app.FlowPhase == "archived" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "已归档的申请不可操作，仅可追加审计备注"})
	}

	if app.Status != "received" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅签收完成的申请可复核"})
	}
	if app.FlowPhase != "submitted" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前流程阶段不允许复核"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "received"
	toPhase := "reviewed"

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			flow_phase = ?, reviewer_id = ?, review_note = ?, reviewed_at = ?, updated_at = ?
		WHERE id = ?
	`, toPhase, userID, req.Remark, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "复核失败"})
	}

	remark := "复核通过"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecordWithPhase(id, userID, userName, "review", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "review", remark)

	return GetApplication(c)
}

func ArchiveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "reviewer" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	app, err := getAppByID(id)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}

	if app.IsArchived || app.FlowPhase == "archived" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "已归档的申请不可重复操作"})
	}

	if app.FlowPhase != "reviewed" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅已复核的申请可归档"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	fromStatus := string(app.Status)
	fromPhase := string(app.FlowPhase)
	toStatus := "received"
	toPhase := "archived"

	now := time.Now()
	_, err = db.GetDB().Exec(`
		UPDATE applications SET
			flow_phase = ?, is_archived = 1, archived_at = ?, updated_at = ?
		WHERE id = ?
	`, toPhase, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "归档失败"})
	}

	remark := "已归档"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecordWithPhase(id, userID, userName, "archive", fromStatus, toStatus, fromPhase, toPhase, remark)
	addAuditNote(id, userID, userName, "archive", remark)

	return GetApplication(c)
}

func BatchProcess(c echo.Context) error {
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	userRole := middleware.GetUserRole(c)

	if userRole != "supervisor" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
	}

	var req models.BatchProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	result := models.BatchProcessResult{
		Success: []int64{},
		Failed:  []int64{},
		Reasons: make(map[int64]string),
	}

	for _, id := range req.IDs {
		app, err := getAppByID(id)
		if err != nil {
			result.Failed = append(result.Failed, id)
			result.Reasons[id] = "申请不存在"
			continue
		}

		if app.IsArchived || app.FlowPhase == "archived" || app.FlowPhase == "reviewed" {
			result.Failed = append(result.Failed, id)
			result.Reasons[id] = "已复核/已归档的申请不可操作"
			continue
		}

		if req.Action == "receive" {
			if app.Status != "pending_receive" && app.Status != "exception" {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "主状态不允许签收"
				continue
			}

			if app.IsOverdue && !req.AllowOverdue {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "逾期单据不能整批放行"
				continue
			}

			fromStatus := string(app.Status)
			fromPhase := string(app.FlowPhase)
			toStatus := "received"

			now := time.Now()
			_, err := db.GetDB().Exec(`
				UPDATE applications SET
					status = ?,
					supervisor_id = ?, received_at = ?,
					exception_reason = '', is_overdue = 0,
					updated_at = ?
				WHERE id = ?
			`, toStatus, userID, now, now, id)
			if err != nil {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "处理失败"
				continue
			}

			addProcessRecordWithPhase(id, userID, userName, "batch_receive",
				fromStatus, toStatus, fromPhase, fromPhase,
				"月底批量签收")
			addAuditNote(id, userID, userName, "batch", "月底批量处理-签收")
			result.Success = append(result.Success, id)
		}
	}

	return c.JSON(http.StatusOK, result)
}
