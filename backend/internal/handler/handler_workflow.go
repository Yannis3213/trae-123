package handler

import (
	"fmt"
	"net/http"
	"strconv"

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

	if req.ResponsiblePerson == "" || req.Deadline == "" || req.ProcessingOpinion == "" || req.AuditRemark == "" {
		h.jsonError(w, http.StatusBadRequest, "负责人、截止日期、加工意见和审核备注不能为空")
		return
	}

	for _, oid := range req.OrderIDs {
		var isOverdue int
		h.DB.QueryRow("SELECT is_overdue FROM batch_orders WHERE id = ?", oid).Scan(&isOverdue)
		if isOverdue == 1 {
			h.jsonError(w, http.StatusBadRequest, "逾期订单不能批量处理")
			return
		}
	}

	username, role := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	now := model.NowStr()

	for _, oid := range req.OrderIDs {
		var currentStatus string
		h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", oid).Scan(&currentStatus)

		_, err := h.DB.Exec(
			"UPDATE batch_orders SET responsible_person=?, deadline=?, processing_opinion=?, audit_remark=?, updated_at=? WHERE id=?",
			req.ResponsiblePerson, req.Deadline, req.ProcessingOpinion, req.AuditRemark, now, oid,
		)
		if err != nil {
			continue
		}

		h.addAuditTrail(oid, "batch_"+req.Action, currentStatus, currentStatus, username, role, displayName+"批量操作："+req.Action, "")
		h.addProcessingRecord(oid, "批量处理-"+req.Action, username, req.ProcessingOpinion, req.AuditRemark)
	}

	h.jsonOK(w, map[string]interface{}{"affected": len(req.OrderIDs)})
}
