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

func addProcessRecord(appID, operatorID int64, operatorName, action, fromStatus, toStatus, remark string) {
	db.GetDB().Exec(`
		INSERT INTO process_records (application_id, operator_id, action, from_status, to_status, remark)
		VALUES (?, ?, ?, ?, ?, ?)
	`, appID, operatorID, action, fromStatus, toStatus, remark)
}

func addAuditNote(appID, operatorID int64, operatorName, noteType, content string) {
	db.GetDB().Exec(`
		INSERT INTO audit_notes (application_id, operator_id, note_type, content)
		VALUES (?, ?, ?, ?)
	`, appID, operatorID, noteType, content)
}

func getCurrentStatus(id int64) string {
	var status string
	db.GetDB().QueryRow("SELECT status FROM applications WHERE id = ?", id).Scan(&status)
	return status
}

func SubmitApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "draft" && currentStatus != "correction" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许提交"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'pending_receive',
			submitted_at = ?,
			updated_at = ?,
			exception_reason = CASE WHEN status = 'correction' THEN '' ELSE exception_reason END
		WHERE id = ?
	`, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "提交失败"})
	}

	remark := "提交互借申请"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecord(id, userID, userName, "submit", currentStatus, "pending_receive", remark)
	addAuditNote(id, userID, userName, "submit", remark)

	return GetApplication(c)
}

func ReturnForCorrection(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "pending_receive" && currentStatus != "exception" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许退回补正"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	if req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请填写退回原因"})
	}

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'correction',
			correction_note = ?,
			supervisor_id = ?,
			updated_at = ?
		WHERE id = ?
	`, req.Reason, userID, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "退回失败"})
	}

	remark := "退回补正: " + req.Reason
	addProcessRecord(id, userID, userName, "return_for_correction", currentStatus, "correction", remark)
	addAuditNote(id, userID, userName, "return_for_correction", remark)

	return GetApplication(c)
}

func ApproveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "pending_receive" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许审核通过"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'pending_receive',
			supervisor_id = ?,
			approved_at = ?,
			updated_at = ?
		WHERE id = ?
	`, userID, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审核失败"})
	}

	remark := "审核通过，等待对方馆发货"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecord(id, userID, userName, "approve", currentStatus, "pending_receive", remark)
	addAuditNote(id, userID, userName, "approve", remark)

	return GetApplication(c)
}

func ReceiveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "pending_receive" && currentStatus != "exception" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许签收"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'received',
			supervisor_id = ?,
			received_at = ?,
			exception_reason = '',
			is_overdue = 0,
			updated_at = ?
		WHERE id = ?
	`, userID, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "签收失败"})
	}

	remark := "签收完成，资料已收到"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecord(id, userID, userName, "receive", currentStatus, "received", remark)
	addAuditNote(id, userID, userName, "receive", remark)

	return GetApplication(c)
}

func MarkException(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "pending_receive" && currentStatus != "received" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许标记异常"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	if req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请填写异常原因"})
	}

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'exception',
			exception_reason = ?,
			supervisor_id = ?,
			updated_at = ?
		WHERE id = ?
	`, req.Reason, userID, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "标记失败"})
	}

	remark := "异常回传: " + req.Reason
	addProcessRecord(id, userID, userName, "mark_exception", currentStatus, "exception", remark)
	addAuditNote(id, userID, userName, "exception", remark)

	return GetApplication(c)
}

func ReviewApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "received" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅签收完成的申请可复核"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'reviewed',
			reviewer_id = ?,
			review_note = ?,
			reviewed_at = ?,
			updated_at = ?
		WHERE id = ?
	`, userID, req.Remark, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "复核失败"})
	}

	remark := "复核通过"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecord(id, userID, userName, "review", currentStatus, "reviewed", remark)
	addAuditNote(id, userID, userName, "review", remark)

	return GetApplication(c)
}

func ArchiveApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	currentStatus := getCurrentStatus(id)
	if currentStatus != "reviewed" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅已复核的申请可归档"})
	}

	var req models.ActionRequest
	c.Bind(&req)

	now := time.Now()
	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			status = 'archived',
			archived_at = ?,
			updated_at = ?
		WHERE id = ?
	`, now, now, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "归档失败"})
	}

	remark := "已归档"
	if req.Remark != "" {
		remark += ": " + req.Remark
	}
	addProcessRecord(id, userID, userName, "archive", currentStatus, "archived", remark)
	addAuditNote(id, userID, userName, "archive", remark)

	return GetApplication(c)
}

func BatchProcess(c echo.Context) error {
	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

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
		currentStatus := getCurrentStatus(id)

		if req.Action == "receive" {
			if currentStatus != "pending_receive" && currentStatus != "exception" {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "状态不允许签收"
				continue
			}

			var isOverdue int
			db.GetDB().QueryRow("SELECT is_overdue FROM applications WHERE id = ?", id).Scan(&isOverdue)
			if isOverdue == 1 && !req.AllowOverdue {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "逾期单据不能整批放行"
				continue
			}

			now := time.Now()
			_, err := db.GetDB().Exec(`
				UPDATE applications SET
					status = 'received',
					supervisor_id = ?,
					received_at = ?,
					exception_reason = '',
					is_overdue = 0,
					updated_at = ?
				WHERE id = ?
			`, userID, now, now, id)
			if err != nil {
				result.Failed = append(result.Failed, id)
				result.Reasons[id] = "处理失败"
				continue
			}

			addProcessRecord(id, userID, userName, "batch_receive", currentStatus, "received", "月底批量签收")
			addAuditNote(id, userID, userName, "batch", "月底批量处理-签收")
			result.Success = append(result.Success, id)
		}
	}

	return c.JSON(http.StatusOK, result)
}
