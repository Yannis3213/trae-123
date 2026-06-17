package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"

	"spare-parts-system/middleware"
	"spare-parts-system/models"

	"github.com/go-chi/chi/v5"
)

type RequisitionHandler struct {
	DB *sql.DB
}

func (h *RequisitionHandler) List(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	statusFilter := r.URL.Query().Get("status")
	scenarioFilter := r.URL.Query().Get("scenario")
	reqNoFilter := r.URL.Query().Get("requisition_no")
	searchFilter := r.URL.Query().Get("search")

	query := `SELECT r.id, r.requisition_no, r.station_id, r.applicant_id, r.status,
		r.spare_part_name, r.spare_part_code, r.quantity, r.purpose, r.urgency, r.scenario,
		r.created_at, r.updated_at, u.name as applicant_name, s.name as station_name,
		COALESCE((SELECT remark FROM requisition_tracks t2 WHERE t2.requisition_id = r.id ORDER BY t2.created_at DESC LIMIT 1), '') as remark
		FROM spare_part_requisitions r
		JOIN users u ON r.applicant_id = u.id
		JOIN stations s ON r.station_id = s.id`
	args := []interface{}{}

	where := ""
	addAnd := func() string {
		if where == "" {
			return " WHERE "
		}
		return " AND "
	}

	if statusFilter != "" {
		where += addAnd() + "r.status = ?"
		args = append(args, statusFilter)
	}
	if scenarioFilter != "" {
		where += addAnd() + "r.scenario = ?"
		args = append(args, scenarioFilter)
	}
	if reqNoFilter != "" {
		where += addAnd() + "r.requisition_no = ?"
		args = append(args, reqNoFilter)
	}
	if searchFilter != "" {
		searchPattern := "%" + searchFilter + "%"
		where += addAnd() + "(r.requisition_no LIKE ? OR r.spare_part_name LIKE ? OR r.spare_part_code LIKE ?)"
		args = append(args, searchPattern, searchPattern, searchPattern)
	}

	query += where + " ORDER BY r.created_at DESC"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询领用单列表失败"})
		return
	}
	defer rows.Close()

	var requisitions []models.SparePartRequisition
	for rows.Next() {
		var req models.SparePartRequisition
		err := rows.Scan(
			&req.ID, &req.RequisitionNo, &req.StationID, &req.ApplicantID, &req.Status,
			&req.SparePartName, &req.SparePartCode, &req.Quantity, &req.Purpose, &req.Urgency, &req.Scenario,
			&req.CreatedAt, &req.UpdatedAt, &req.ApplicantName, &req.StationName, &req.Remark,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析领用单数据失败"})
			return
		}
		if user != nil {
			req.CanAction = models.ComputeCanAction(req.Status, user.Role)
		}
		requisitions = append(requisitions, req)
	}
	if requisitions == nil {
		requisitions = []models.SparePartRequisition{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(requisitions)
}

func (h *RequisitionHandler) Get(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	id := chi.URLParam(r, "id")

	var req models.SparePartRequisition
	err := h.DB.QueryRow(
		`SELECT r.id, r.requisition_no, r.station_id, r.applicant_id, r.status,
		r.spare_part_name, r.spare_part_code, r.quantity, r.purpose, r.urgency, r.scenario,
		r.created_at, r.updated_at, u.name as applicant_name, s.name as station_name,
		COALESCE((SELECT remark FROM requisition_tracks t2 WHERE t2.requisition_id = r.id ORDER BY t2.created_at DESC LIMIT 1), '') as remark
		FROM spare_part_requisitions r
		JOIN users u ON r.applicant_id = u.id
		JOIN stations s ON r.station_id = s.id
		WHERE r.id = ?`, id,
	).Scan(
		&req.ID, &req.RequisitionNo, &req.StationID, &req.ApplicantID, &req.Status,
		&req.SparePartName, &req.SparePartCode, &req.Quantity, &req.Purpose, &req.Urgency, &req.Scenario,
		&req.CreatedAt, &req.UpdatedAt, &req.ApplicantName, &req.StationName, &req.Remark,
	)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单不存在"})
		return
	}
	if user != nil {
		req.CanAction = models.ComputeCanAction(req.Status, user.Role)
	}

	tracks, err := h.getTracks(req.ID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询处理轨迹失败"})
		return
	}

	attachments, err := h.getAttachments(req.ID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询附件失败"})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	flatResp := map[string]interface{}{
		"id":              req.ID,
		"requisition_no":  req.RequisitionNo,
		"station_id":      req.StationID,
		"applicant_id":    req.ApplicantID,
		"status":          req.Status,
		"spare_part_name": req.SparePartName,
		"spare_part_code": req.SparePartCode,
		"quantity":        req.Quantity,
		"purpose":         req.Purpose,
		"urgency":         req.Urgency,
		"scenario":        req.Scenario,
		"remark":          req.Remark,
		"created_at":      req.CreatedAt,
		"updated_at":      req.UpdatedAt,
		"can_action":      req.CanAction,
		"applicant":       req.ApplicantName,
		"station":         req.StationName,
		"tracks":          tracks,
		"attachments":     attachments,
	}
	json.NewEncoder(w).Encode(flatResp)
}

func (h *RequisitionHandler) getTracks(requisitionID int) ([]models.RequisitionTrack, error) {
	rows, err := h.DB.Query(
		`SELECT t.id, t.requisition_id, t.action, t.actor_id, t.actor_role, t.remark, t.created_at, u.name
		FROM requisition_tracks t
		JOIN users u ON t.actor_id = u.id
		WHERE t.requisition_id = ?
		ORDER BY t.created_at ASC`, requisitionID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var tracks []models.RequisitionTrack
	for rows.Next() {
		var t models.RequisitionTrack
		err := rows.Scan(&t.ID, &t.RequisitionID, &t.Action, &t.ActorID, &t.ActorRole, &t.Remark, &t.CreatedAt, &t.ActorName)
		if err != nil {
			return nil, err
		}
		tracks = append(tracks, t)
	}
	return tracks, nil
}

func (h *RequisitionHandler) getAttachments(requisitionID int) ([]models.RequisitionAttachment, error) {
	rows, err := h.DB.Query(
		`SELECT id, requisition_id, filename, file_path, uploaded_by, uploaded_at
		FROM requisition_attachments
		WHERE requisition_id = ?`, requisitionID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var attachments []models.RequisitionAttachment
	for rows.Next() {
		var a models.RequisitionAttachment
		err := rows.Scan(&a.ID, &a.RequisitionID, &a.Filename, &a.FilePath, &a.UploadedBy, &a.UploadedAt)
		if err != nil {
			return nil, err
		}
		attachments = append(attachments, a)
	}
	return attachments, nil
}

func (h *RequisitionHandler) Create(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}
	if user.Role != "site_duty_officer" {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅站点值班员可创建领用单"})
		return
	}

	var input models.SparePartRequisitionInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "请求参数格式错误"})
		return
	}

	if input.RequisitionNo == "" || input.SparePartName == "" || input.SparePartCode == "" || input.Quantity <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "必填字段不能为空，数量必须大于0"})
		return
	}

	if input.Urgency == "" {
		input.Urgency = "normal"
	}
	if input.Scenario == "" {
		input.Scenario = "normal"
	}

	result, err := h.DB.Exec(
		`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario)
		VALUES (?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, ?)`,
		input.RequisitionNo, input.StationID, user.ID, input.SparePartName, input.SparePartCode, input.Quantity, input.Purpose, input.Urgency, input.Scenario,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "创建领用单失败，领用单号可能已存在"})
		return
	}

	id, _ := result.LastInsertId()

	h.DB.Exec(
		`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'submit', ?, ?, '创建领用单')`,
		id, user.ID, user.Role,
	)

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{"id": id, "requisition_no": input.RequisitionNo})
}

func (h *RequisitionHandler) Update(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}
	if user.Role != "site_duty_officer" {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅站点值班员可编辑领用单"})
		return
	}

	id := chi.URLParam(r, "id")

	var currentStatus string
	err := h.DB.QueryRow("SELECT status FROM spare_part_requisitions WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单不存在"})
		return
	}
	if currentStatus != "pending_correction" {
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅待补正状态的领用单可以编辑"})
		return
	}

	var input models.SparePartRequisitionInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "请求参数格式错误"})
		return
	}

	_, err = h.DB.Exec(
		`UPDATE spare_part_requisitions SET spare_part_name=?, spare_part_code=?, quantity=?, purpose=?, urgency=?, scenario=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		input.SparePartName, input.SparePartCode, input.Quantity, input.Purpose, input.Urgency, input.Scenario, id,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "更新领用单失败"})
		return
	}

	h.DB.Exec(
		`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'correct', ?, ?, '修正领用单')`,
		id, user.ID, user.Role,
	)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "更新成功"})
}

func (h *RequisitionHandler) Correct(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}
	if user.Role != "site_duty_officer" {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅站点值班员可补正领用单"})
		return
	}

	id := chi.URLParam(r, "id")

	var currentStatus, currentName, currentCode, currentPurpose, currentUrgency, currentScenario string
	var currentQty int
	err := h.DB.QueryRow(
		"SELECT status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario FROM spare_part_requisitions WHERE id = ?",
		id,
	).Scan(&currentStatus, &currentName, &currentCode, &currentQty, &currentPurpose, &currentUrgency, &currentScenario)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单不存在"})
		return
	}
	if currentStatus != "pending_correction" {
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅待补正状态的领用单可以补正"})
		return
	}

	var input models.CorrectionRequest
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "请求参数格式错误"})
		return
	}

	newName := currentName
	if input.SparePartName != "" {
		newName = input.SparePartName
	}
	newCode := currentCode
	if input.SparePartCode != "" {
		newCode = input.SparePartCode
	}
	newQty := currentQty
	if input.Quantity > 0 {
		newQty = input.Quantity
	}
	newPurpose := currentPurpose
	if input.Purpose != "" {
		newPurpose = input.Purpose
	}
	newUrgency := currentUrgency
	if input.Urgency != "" {
		newUrgency = input.Urgency
	}
	newScenario := currentScenario
	if input.Scenario != "" {
		newScenario = input.Scenario
	}

	_, err = h.DB.Exec(
		`UPDATE spare_part_requisitions SET spare_part_name=?, spare_part_code=?, quantity=?, purpose=?, urgency=?, scenario=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		newName, newCode, newQty, newPurpose, newUrgency, newScenario, id,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "补正领用单失败"})
		return
	}

	remark := input.Remark
	if remark == "" {
		remark = "补正领用单信息"
	}
	h.DB.Exec(
		`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'correct', ?, ?, ?)`,
		id, user.ID, user.Role, remark,
	)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "补正成功"})
}

func (h *RequisitionHandler) Action(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}

	id := chi.URLParam(r, "id")
	var req models.ActionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "请求参数格式错误"})
		return
	}

	var currentStatus string
	err := h.DB.QueryRow("SELECT status FROM spare_part_requisitions WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单不存在"})
		return
	}

	var newStatus string
	var trackAction string

	switch req.Action {
	case "submit":
		if user.Role != "site_duty_officer" {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅站点值班员可提交领用单"})
			return
		}
		if currentStatus != "pending_correction" {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅待补正状态的领用单可以提交"})
			return
		}
		newStatus = "under_review"
		trackAction = "submit"

	case "correct":
		if user.Role != "site_duty_officer" {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅站点值班员可修正领用单"})
			return
		}
		if currentStatus != "pending_correction" {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅待补正状态的领用单可以修正"})
			return
		}
		newStatus = "pending_correction"
		trackAction = "correct"

	case "process":
		if user.Role != "ops_engineer" {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅运维工程师可处理领用单"})
			return
		}
		if currentStatus != "under_review" {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅复核中状态的领用单可以处理"})
			return
		}
		newStatus = "completed"
		trackAction = "process"

	case "reject":
		if user.Role == "ops_engineer" {
			if currentStatus != "under_review" {
				w.WriteHeader(http.StatusConflict)
				json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅复核中状态的领用单可以驳回"})
				return
			}
		} else if user.Role == "ops_manager" {
			if currentStatus != "completed" {
				w.WriteHeader(http.StatusConflict)
				json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅办结状态的领用单可以驳回"})
				return
			}
		} else {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：当前角色无权驳回领用单"})
			return
		}
		newStatus = "rejected"
		trackAction = "reject"

	case "review":
		if user.Role != "ops_manager" {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅运营经理可复核领用单"})
			return
		}
		if currentStatus != "completed" {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅办结状态的领用单可以复核"})
			return
		}
		newStatus = "completed"
		trackAction = "review"

	case "request_correction":
		if user.Role != "ops_engineer" {
			w.WriteHeader(http.StatusForbidden)
			json.NewEncoder(w).Encode(map[string]string{"error": "权限不足：仅运维工程师可退回补正领用单"})
			return
		}
		if currentStatus != "under_review" {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": "状态冲突：仅复核中状态的领用单可以退回补正"})
			return
		}
		newStatus = "pending_correction"
		trackAction = "request_correction"

	default:
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": fmt.Sprintf("未知操作类型: %s", req.Action)})
		return
	}

	_, err = h.DB.Exec(
		"UPDATE spare_part_requisitions SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
		newStatus, id,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "更新领用单状态失败"})
		return
	}

	remark := req.Remark
	if remark == "" {
		remark = fmt.Sprintf("执行操作: %s", trackAction)
	}
	h.DB.Exec(
		`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, ?, ?, ?, ?)`,
		id, trackAction, user.ID, user.Role, remark,
	)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"message":        "操作成功",
		"new_status":     newStatus,
		"action":         trackAction,
		"requisition_id": id,
	})
}

func (h *RequisitionHandler) NextRequisitionNo(w http.ResponseWriter, r *http.Request) {
	var count int
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions").Scan(&count)
	nextNo := fmt.Sprintf("REQ-2026-%03d", count+1)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"requisition_no": nextNo})
}

func parseIntQueryParam(r *http.Request, param string) (int, bool) {
	val := r.URL.Query().Get(param)
	if val == "" {
		return 0, false
	}
	n, err := strconv.Atoi(val)
	if err != nil {
		return 0, false
	}
	return n, true
}
