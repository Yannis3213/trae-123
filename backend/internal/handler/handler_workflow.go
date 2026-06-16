package handler

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"batch-order-system/internal/model"

	"github.com/go-chi/chi/v5"
)

func (h *Handler) SupplementBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var status string
	h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", id).Scan(&status)
	if status != "draft" {
		h.jsonError(w, http.StatusBadRequest, "只能补齐草稿状态的加工单")
		return
	}

	var req model.SupplementRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec(
		`UPDATE batch_orders SET material_name=?, material_spec=?, quantity=?, unit=?, audit_remark=?, updated_at=? WHERE id=?`,
		req.MaterialName, req.MaterialSpec, req.Quantity, req.Unit, req.AuditRemark, now, id,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, _ := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "supplement", "draft", "draft", username, "production_planner", displayName+"补齐了材料信息", "")
	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) SubmitForReview(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var status string
	h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", id).Scan(&status)
	if status != "draft" {
		h.jsonError(w, http.StatusBadRequest, "只能提交草稿状态的加工单")
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec("UPDATE batch_orders SET status='pending_review', updated_at=? WHERE id=?", now, id)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, _ := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "submit", "draft", "pending_review", username, "production_planner", displayName+"提交了审核", "")

	var qcUsers []int64
	rows, _ := h.DB.Query("SELECT id FROM users WHERE role = 'qc_supervisor'")
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var uid int64
			rows.Scan(&uid)
			qcUsers = append(qcUsers, uid)
		}
	}
	var orderNo string
	h.DB.QueryRow("SELECT order_no FROM batch_orders WHERE id = ?", id).Scan(&orderNo)
	for _, uid := range qcUsers {
		h.addNotification(uid, "新加工单待审核", "加工单 "+orderNo+" 已提交审核，请及时处理", "warning", id)
	}

	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) ReviewBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var status string
	h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", id).Scan(&status)
	if status != "pending_review" {
		h.jsonError(w, http.StatusBadRequest, "只能审核待审核状态的加工单")
		return
	}

	var req model.ReviewRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec(
		"UPDATE batch_orders SET processing_opinion=?, audit_remark=?, updated_at=? WHERE id=?",
		req.ProcessingOpinion, req.AuditRemark, now, id,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, _ := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "review", "pending_review", "pending_review", username, "qc_supervisor", displayName+"审核了加工单，意见："+req.ProcessingOpinion, "")
	h.addProcessingRecord(id, "品控办理", username, req.ProcessingOpinion, req.AuditRemark)

	var createdBy int64
	h.DB.QueryRow("SELECT created_by FROM batch_orders WHERE id = ?", id).Scan(&createdBy)
	var orderNo string
	h.DB.QueryRow("SELECT order_no FROM batch_orders WHERE id = ?", id).Scan(&orderNo)
	h.addNotification(createdBy, "加工单已审核", "加工单 "+orderNo+" 已完成审核", "info", id)

	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) ArchiveBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var status string
	h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", id).Scan(&status)
	if status != "pending_review" {
		h.jsonError(w, http.StatusBadRequest, "只能归档待审核状态的加工单")
		return
	}

	var req model.ArchiveRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec(
		"UPDATE batch_orders SET status='archived', audit_remark=?, updated_at=? WHERE id=?",
		req.AuditRemark, now, id,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, _ := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "archive", "pending_review", "archived", username, "production_manager", displayName+"归档了加工单", "")
	h.addProcessingRecord(id, "生产归档", username, "已完成归档", req.AuditRemark)

	var batchNo, materialName string
	h.DB.QueryRow("SELECT batch_no, material_name FROM batch_orders WHERE id = ?", id).Scan(&batchNo, &materialName)
	sampleNo := fmt.Sprintf("S-%s", batchNo)
	h.addSampleArchive(id, sampleNo, materialName+"留样", "中央厨房冷库A区", username, "月底集中归档留样")

	var createdBy int64
	h.DB.QueryRow("SELECT created_by FROM batch_orders WHERE id = ?", id).Scan(&createdBy)
	var orderNo string
	h.DB.QueryRow("SELECT order_no FROM batch_orders WHERE id = ?", id).Scan(&orderNo)
	h.addNotification(createdBy, "加工单已归档", "加工单 "+orderNo+" 已归档", "success", id)

	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) CorrectBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var req model.CorrectRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if req.ExceptionReason == "" {
		h.jsonError(w, http.StatusBadRequest, "补正操作必须提供异常原因")
		return
	}

	fieldMap := map[string]string{
		"batch_no": "batch_no", "material_name": "material_name", "material_spec": "material_spec",
		"quantity": "quantity", "unit": "unit", "responsible_person": "responsible_person",
		"deadline": "deadline", "processing_opinion": "processing_opinion", "audit_remark": "audit_remark",
	}

	dbField, ok := fieldMap[req.CorrectField]
	if !ok {
		h.jsonError(w, http.StatusBadRequest, "无效的补正字段: "+req.CorrectField)
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec("UPDATE batch_orders SET "+dbField+"=?, updated_at=? WHERE id=?", req.CorrectValue, now, id)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, role := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "correct", "", "", username, role, displayName+"补正了字段["+req.CorrectField+"]为："+req.CorrectValue, req.ExceptionReason)

	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) BatchAction(w http.ResponseWriter, r *http.Request) {
	var req model.BatchActionRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if len(req.OrderIDs) == 0 {
		h.jsonError(w, http.StatusBadRequest, "请选择至少一个加工单")
		return
	}

	username, role := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)

	userMeta := fmt.Sprintf("责任人：%s；截止：%s；处理意见：%s；审核备注：%s",
		req.ResponsiblePerson, req.Deadline, req.ProcessingOpinion, req.AuditRemark)

	missingFields := []string{}
	if req.ResponsiblePerson == "" {
		missingFields = append(missingFields, "责任人")
	}
	if req.Deadline == "" {
		missingFields = append(missingFields, "截止日期")
	}
	if req.ProcessingOpinion == "" {
		missingFields = append(missingFields, "加工意见")
	}
	if req.AuditRemark == "" {
		missingFields = append(missingFields, "审核备注")
	}
	if len(missingFields) > 0 {
		missingMsg := "必填项缺失：" + strings.Join(missingFields, "、")
		detailText := missingMsg + "；" + userMeta
		for _, oid := range req.OrderIDs {
			var currentStatus string
			h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", oid).Scan(&currentStatus)
			h.addAuditTrail(oid, "batch_exception_"+req.Action, currentStatus, currentStatus, username, role, detailText, missingMsg)
			h.addProcessingRecord(oid, "批量处理异常-必填缺失", username, missingMsg, req.AuditRemark)
		}
		h.jsonError(w, http.StatusBadRequest, missingMsg)
		return
	}

	overdueOrderIDs := []int64{}
	overdueOrderNos := []string{}
	for _, oid := range req.OrderIDs {
		var isOverdue int
		var orderNo string
		h.DB.QueryRow("SELECT is_overdue, order_no FROM batch_orders WHERE id = ?", oid).Scan(&isOverdue, &orderNo)
		if isOverdue == 1 {
			overdueOrderIDs = append(overdueOrderIDs, oid)
			overdueOrderNos = append(overdueOrderNos, orderNo)
		}
	}
	if len(overdueOrderIDs) > 0 {
		overdueMsg := "逾期单据不能整批放行：" + strings.Join(overdueOrderNos, "、")
		for _, oid := range req.OrderIDs {
			var currentStatus string
			h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", oid).Scan(&currentStatus)
			overdueFlag := ""
			for _, oo := range overdueOrderIDs {
				if oo == oid {
					overdueFlag = "（本单逾期）"
					break
				}
			}
			detailText := overdueMsg + overdueFlag + "；" + userMeta
			h.addAuditTrail(oid, "batch_exception_"+req.Action, currentStatus, currentStatus, username, role, detailText, overdueMsg)
			h.addProcessingRecord(oid, "批量处理异常-逾期拦截", username, overdueMsg+overdueFlag, req.AuditRemark)
		}
		h.jsonError(w, http.StatusBadRequest, overdueMsg)
		return
	}

	now := model.NowStr()
	successCount := 0
	failedOrderIDs := []int64{}
	failedOrderNos := []string{}

	for _, oid := range req.OrderIDs {
		var currentStatus string
		var orderNo string
		h.DB.QueryRow("SELECT status, order_no FROM batch_orders WHERE id = ?", oid).Scan(&currentStatus, &orderNo)

		_, err := h.DB.Exec(
			"UPDATE batch_orders SET responsible_person=?, deadline=?, processing_opinion=?, audit_remark=?, updated_at=? WHERE id=?",
			req.ResponsiblePerson, req.Deadline, req.ProcessingOpinion, req.AuditRemark, now, oid,
		)
		if err != nil {
			failedOrderIDs = append(failedOrderIDs, oid)
			failedOrderNos = append(failedOrderNos, orderNo)
			failText := "更新失败：" + err.Error() + "；" + userMeta
			h.addAuditTrail(oid, "batch_exception_"+req.Action, currentStatus, currentStatus, username, role, failText, err.Error())
			h.addProcessingRecord(oid, "批量处理异常-更新失败", username, "更新失败："+err.Error(), req.AuditRemark)
			continue
		}

		successCount++
		detailText := displayName + "批量操作：" + req.Action + "；" + userMeta
		h.addAuditTrail(oid, "batch_"+req.Action, currentStatus, currentStatus, username, role, detailText, "")
		h.addProcessingRecord(oid, "批量处理-"+req.Action, username, req.ProcessingOpinion, req.AuditRemark)
	}

	if len(failedOrderIDs) > 0 {
		failMsg := fmt.Sprintf("批量处理部分失败：成功 %d 个，失败 %d 个（%s）", successCount, len(failedOrderIDs), strings.Join(failedOrderNos, "、"))
		h.jsonError(w, http.StatusBadRequest, failMsg)
		return
	}

	h.jsonOK(w, map[string]interface{}{"affected": successCount})
}
