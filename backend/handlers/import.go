package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"spare-parts-system/middleware"
	"spare-parts-system/models"

	"github.com/go-chi/chi/v5"
)

type ImportHandler struct {
	DB *sql.DB
}

func (h *ImportHandler) BatchImport(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}

	var req models.BatchImportRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "请求参数格式错误"})
		return
	}

	if req.Mode != "create" && req.Mode != "overwrite" && req.Mode != "conflict" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "导入模式无效，必须为 create/overwrite/conflict"})
		return
	}

	if len(req.Items) == 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "导入数据不能为空"})
		return
	}

	batchNo := fmt.Sprintf("BATCH-%s-%03d", time.Now().Format("20060102"), time.Now().UnixNano()%1000)

	result, err := h.DB.Exec(
		`INSERT INTO import_records (batch_no, mode, total_count, success_count, fail_count, status) VALUES (?, ?, ?, 0, 0, 'processing')`,
		batchNo, req.Mode, len(req.Items),
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "创建导入记录失败"})
		return
	}
	importID, _ := result.LastInsertId()

	successCount := 0
	failCount := 0
	skipCount := 0

	for _, item := range req.Items {
		rowData, _ := json.Marshal(item)
		newID, skipped, importErr := h.processImportItem(importID, req.Mode, item, user.ID)
		if skipped {
			skipCount++
			h.DB.Exec(
				`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, 0, ?, 'conflict_skip', ?, ?)`,
				importID, item.RequisitionNo, fmt.Sprintf("领用单号 %s 已存在，冲突模式跳过", item.RequisitionNo), user.ID,
			)
			continue
		}
		if importErr != nil {
			failCount++
			h.DB.Exec(
				`INSERT INTO import_retry_records (import_record_id, row_data, error_message, retry_count, status) VALUES (?, ?, ?, 0, 'pending')`,
				importID, string(rowData), importErr.Error(),
			)
			h.DB.Exec(
				`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, 0, ?, 'create_failed', ?, ?)`,
				importID, item.RequisitionNo, importErr.Error(), user.ID,
			)
		} else {
			successCount++
			action := "create"
			if req.Mode == "overwrite" && newID != 0 {
				action = "overwrite"
			}
			h.DB.Exec(
				`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, ?, ?, ?, ?, ?)`,
				importID, newID, item.RequisitionNo, action, fmt.Sprintf("%s领用单成功", action), user.ID,
			)
		}
	}

	finalStatus := "completed"
	if failCount == len(req.Items) {
		finalStatus = "failed"
	}
	h.DB.Exec(
		`UPDATE import_records SET success_count = ?, fail_count = ?, skip_count = ?, status = ? WHERE id = ?`,
		successCount, failCount, skipCount, finalStatus, importID,
	)

	resp := models.BatchImportResult{
		BatchNo:      batchNo,
		TotalCount:   len(req.Items),
		SuccessCount: successCount,
		FailCount:    failCount,
		SkipCount:    skipCount,
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *ImportHandler) processImportItem(importID int64, mode string, item models.SparePartRequisitionInput, userID int) (int64, bool, error) {
	tx, err := h.DB.Begin()
	if err != nil {
		return 0, false, fmt.Errorf("开启事务失败")
	}
	defer tx.Rollback()

	if item.Urgency == "" {
		item.Urgency = "normal"
	}
	if item.Scenario == "" {
		item.Scenario = "normal"
	}

	var existingID int
	err = tx.QueryRow("SELECT id FROM spare_part_requisitions WHERE requisition_no = ?", item.RequisitionNo).Scan(&existingID)

	switch mode {
	case "create":
		if err == nil {
			return 0, false, fmt.Errorf("领用单号 %s 已存在，创建模式不允许重复", item.RequisitionNo)
		}
		result, err := tx.Exec(
			`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario)
			VALUES (?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, ?)`,
			item.RequisitionNo, item.StationID, item.ApplicantID,
			item.SparePartName, item.SparePartCode, item.Quantity, item.Purpose, item.Urgency, item.Scenario,
		)
		if err != nil {
			return 0, false, fmt.Errorf("插入领用单 %s 失败: %v", item.RequisitionNo, err)
		}
		newID, _ := result.LastInsertId()
		tx.Exec(
			`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'submit', ?, ?, '批量导入创建')`,
			newID, userID, "system",
		)
		if err := tx.Commit(); err != nil {
			return 0, false, err
		}
		return newID, false, nil

	case "overwrite":
		if err == nil {
			_, err = tx.Exec(
				`UPDATE spare_part_requisitions SET spare_part_name=?, spare_part_code=?, quantity=?, purpose=?, urgency=?, scenario=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
				item.SparePartName, item.SparePartCode, item.Quantity, item.Purpose, item.Urgency, item.Scenario, existingID,
			)
			if err != nil {
				return 0, false, fmt.Errorf("更新领用单 %s 失败: %v", item.RequisitionNo, err)
			}
			tx.Exec(
				`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'correct', ?, ?, '批量导入覆盖更新')`,
				existingID, userID, "system",
			)
			if err := tx.Commit(); err != nil {
				return 0, false, err
			}
			return int64(existingID), false, nil
		}
		result, err := tx.Exec(
			`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario)
			VALUES (?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, ?)`,
			item.RequisitionNo, item.StationID, item.ApplicantID,
			item.SparePartName, item.SparePartCode, item.Quantity, item.Purpose, item.Urgency, item.Scenario,
		)
		if err != nil {
			return 0, false, fmt.Errorf("插入领用单 %s 失败: %v", item.RequisitionNo, err)
		}
		newID, _ := result.LastInsertId()
		tx.Exec(
			`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'submit', ?, ?, '批量导入创建')`,
			newID, userID, "system",
		)
		if err := tx.Commit(); err != nil {
			return 0, false, err
		}
		return newID, false, nil

	case "conflict":
		if err == nil {
			return 0, true, nil
		}
		result, err := tx.Exec(
			`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario)
			VALUES (?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, ?)`,
			item.RequisitionNo, item.StationID, item.ApplicantID,
			item.SparePartName, item.SparePartCode, item.Quantity, item.Purpose, item.Urgency, item.Scenario,
		)
		if err != nil {
			return 0, false, fmt.Errorf("插入领用单 %s 失败: %v", item.RequisitionNo, err)
		}
		newID, _ := result.LastInsertId()
		tx.Exec(
			`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, 'submit', ?, ?, '批量导入创建')`,
			newID, userID, "system",
		)
		if err := tx.Commit(); err != nil {
			return 0, false, err
		}
		return newID, false, nil
	}

	return 0, false, fmt.Errorf("未知导入模式")
}

func (h *ImportHandler) ListImports(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		`SELECT id, batch_no, mode, total_count, success_count, fail_count, skip_count, status, created_at
		FROM import_records ORDER BY created_at DESC`,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询导入记录失败"})
		return
	}
	defer rows.Close()

	var records []models.ImportRecord
	for rows.Next() {
		var rec models.ImportRecord
		err := rows.Scan(&rec.ID, &rec.BatchNo, &rec.Mode, &rec.TotalCount, &rec.SuccessCount, &rec.FailCount, &rec.SkipCount, &rec.Status, &rec.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析导入记录失败"})
			return
		}
		records = append(records, rec)
	}
	if records == nil {
		records = []models.ImportRecord{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(records)
}

func (h *ImportHandler) GetRetries(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	rows, err := h.DB.Query(
		`SELECT id, import_record_id, row_data, error_message, retry_count, last_retry_at, status
		FROM import_retry_records WHERE import_record_id = ? ORDER BY id`,
		id,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询重试记录失败"})
		return
	}
	defer rows.Close()

	var retries []models.ImportRetryRecord
	for rows.Next() {
		var rec models.ImportRetryRecord
		err := rows.Scan(&rec.ID, &rec.ImportRecordID, &rec.RowData, &rec.ErrorMessage, &rec.RetryCount, &rec.LastRetryAt, &rec.Status)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析重试记录失败"})
			return
		}
		rec.Retried = rec.Status == "success"
		retries = append(retries, rec)
	}
	if retries == nil {
		retries = []models.ImportRetryRecord{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(retries)
}

func (h *ImportHandler) GetAuditLogs(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	rows, err := h.DB.Query(
		`SELECT id, import_record_id, requisition_id, requisition_no, action, detail, actor_id, created_at
		FROM import_audit_logs WHERE import_record_id = ? ORDER BY id`,
		id,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询审计记录失败"})
		return
	}
	defer rows.Close()

	var logs []models.ImportAuditLog
	for rows.Next() {
		var l models.ImportAuditLog
		err := rows.Scan(&l.ID, &l.ImportRecordID, &l.RequisitionID, &l.RequisitionNo, &l.Action, &l.Detail, &l.ActorID, &l.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析审计记录失败"})
			return
		}
		logs = append(logs, l)
	}
	if logs == nil {
		logs = []models.ImportAuditLog{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(logs)
}

func (h *ImportHandler) RetryRecord(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}

	importID := chi.URLParam(r, "id")
	retryID := chi.URLParam(r, "rid")

	var retry models.ImportRetryRecord
	err := h.DB.QueryRow(
		`SELECT id, import_record_id, row_data, error_message, retry_count, last_retry_at, status
		FROM import_retry_records WHERE id = ? AND import_record_id = ?`,
		retryID, importID,
	).Scan(&retry.ID, &retry.ImportRecordID, &retry.RowData, &retry.ErrorMessage, &retry.RetryCount, &retry.LastRetryAt, &retry.Status)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "重试记录不存在"})
		return
	}

	if retry.Status == "exhausted" {
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "重试次数已用尽，无法继续重试"})
		return
	}
	if retry.Status == "success" {
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "该记录已重试成功，无需再次重试"})
		return
	}

	var item models.SparePartRequisitionInput
	if err := json.Unmarshal([]byte(retry.RowData), &item); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "解析原始数据失败"})
		return
	}

	newID, skipped, importErr := h.processImportItem(int64(retry.ImportRecordID), "create", item, user.ID)
	if skipped {
		h.DB.Exec(
			`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, 0, ?, 'conflict_skip', ?, ?)`,
			retry.ImportRecordID, item.RequisitionNo, fmt.Sprintf("领用单号 %s 已存在，冲突模式跳过", item.RequisitionNo), user.ID,
		)
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单号已存在，无需重试"})
		return
	}
	if importErr != nil {
		newRetryCount := retry.RetryCount + 1
		newStatus := "pending"
		if newRetryCount >= 3 {
			newStatus = "exhausted"
		}
		h.DB.Exec(
			`UPDATE import_retry_records SET retry_count = ?, last_retry_at = CURRENT_TIMESTAMP, status = ?, error_message = ? WHERE id = ?`,
			newRetryCount, newStatus, importErr.Error(), retry.ID,
		)
		h.DB.Exec(
			`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, 0, ?, 'retry_failed', ?, ?)`,
			retry.ImportRecordID, item.RequisitionNo, importErr.Error(), user.ID,
		)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": fmt.Sprintf("重试失败: %s", importErr.Error())})
		return
	}

	h.DB.Exec(
		`UPDATE import_retry_records SET retry_count = retry_count + 1, last_retry_at = CURRENT_TIMESTAMP, status = 'success' WHERE id = ?`,
		retry.ID,
	)
	h.DB.Exec(
		`UPDATE import_records SET success_count = success_count + 1, fail_count = fail_count - 1 WHERE id = ?`,
		importID,
	)
	h.DB.Exec(
		`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, ?, ?, 'retry_success', ?, ?)`,
		retry.ImportRecordID, newID, item.RequisitionNo, "重试成功", user.ID,
	)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "重试成功"})
}
