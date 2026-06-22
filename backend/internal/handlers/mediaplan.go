package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"mediaplan-system/internal/database"
	"mediaplan-system/internal/middleware"
	"mediaplan-system/internal/models"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func scanMediaPlan(row interface {
	Scan(dest ...interface{}) error
}) (*models.MediaPlan, error) {
	var p models.MediaPlan
	var closedAt sql.NullTime
	var assignee, reviewer, outcome, lastCorrection, rejectSource sql.NullString
	var isOverdue, needCorrection sql.NullBool

	err := row.Scan(
		&p.ID, &p.Title, &p.ClientName, &p.Description,
		&p.Status, &outcome, &p.TotalBudget, &p.Deadline,
		&p.CreatedBy, &assignee, &reviewer, &isOverdue, &needCorrection,
		&lastCorrection, &rejectSource, &p.CreatedAt, &p.UpdatedAt, &closedAt,
	)
	if err != nil {
		return nil, err
	}

	if outcome.Valid {
		p.Outcome = outcome.String
	}
	if assignee.Valid {
		p.Assignee = assignee.String
	}
	if reviewer.Valid {
		p.Reviewer = reviewer.String
	}
	if lastCorrection.Valid {
		p.LastCorrection = lastCorrection.String
	}
	if rejectSource.Valid {
		p.RejectSource = rejectSource.String
	}
	p.IsOverdue = isOverdue.Valid && isOverdue.Bool
	p.NeedCorrection = needCorrection.Valid && needCorrection.Bool
	if closedAt.Valid {
		p.ClosedAt = &closedAt.Time
	}

	return &p, nil
}

func addTrack(planID, operatorID, operatorName, action, remark, fromStatus, toStatus string) {
	database.DB.Exec(`INSERT INTO processing_tracks
		(id, media_plan_id, operator_id, operator_name, action, remark, from_status, to_status, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), planID, operatorID, operatorName, action, remark, fromStatus, toStatus, time.Now())
}

func GetStats(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	var stats models.StatsSummary

	var baseQuery string
	var args []interface{}

	switch user.Role {
	case models.RoleClientExec:
		baseQuery = "SELECT status, is_overdue, need_correction FROM media_plans WHERE created_by = ?"
		args = append(args, user.UserID)
	case models.RoleCreativeDir:
		baseQuery = "SELECT status, is_overdue, need_correction FROM media_plans WHERE (assignee = ? OR status IN ('待派发'))"
		args = append(args, user.UserID)
	case models.RoleAccountDir:
		baseQuery = "SELECT status, is_overdue, need_correction FROM media_plans WHERE status IN ('处理中','已关闭')"
	default:
		baseQuery = "SELECT status, is_overdue, need_correction FROM media_plans"
	}

	rows, err := database.DB.Query(baseQuery, args...)
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	for rows.Next() {
		var status string
		var isOverdue, needCorrection sql.NullBool
		rows.Scan(&status, &isOverdue, &needCorrection)
		stats.TotalCount++
		switch status {
		case models.StatusPendingDispatch:
			stats.PendingDispatch++
		case models.StatusProcessing:
			stats.ProcessingCount++
		case models.StatusClosed:
			stats.ClosedCount++
		}
		if isOverdue.Valid && isOverdue.Bool {
			stats.OverdueCount++
		}
		if needCorrection.Valid && needCorrection.Bool {
			stats.NeedCorrection++
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stats)
}

func ListMediaPlans(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	statusFilter := r.URL.Query().Get("status")

	var query string
	var args []interface{}

	switch user.Role {
	case models.RoleClientExec:
		query = `SELECT id, title, client_name, description, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE created_by = ?`
		args = append(args, user.UserID)
	case models.RoleCreativeDir:
		query = `SELECT id, title, client_name, description, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE (assignee = ? OR status = '待派发')`
		args = append(args, user.UserID)
	case models.RoleAccountDir:
		query = `SELECT id, title, client_name, description, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE status IN ('处理中','已关闭')`
	default:
		query = `SELECT id, title, client_name, description, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at FROM media_plans`
	}

	if statusFilter != "" {
		query += " AND status = ?"
		args = append(args, statusFilter)
	}
	query += " ORDER BY updated_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		http.Error(w, "查询失败: "+err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	plans := make([]*models.MediaPlan, 0)
	for rows.Next() {
		p, err := scanMediaPlan(rows)
		if err == nil {
			plans = append(plans, p)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(plans)
}

func GetMediaPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	id := chi.URLParam(r, "id")

	row := database.DB.QueryRow(`SELECT id, title, client_name, description, status, outcome, total_budget, deadline,
		created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
		created_at, updated_at, closed_at FROM media_plans WHERE id = ?`, id)

	p, err := scanMediaPlan(row)
	if err == sql.ErrNoRows {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}

	canView := false
	switch user.Role {
	case models.RoleClientExec:
		canView = p.CreatedBy == user.UserID
	case models.RoleCreativeDir:
		canView = p.Status == models.StatusPendingDispatch || p.Assignee == user.UserID
	case models.RoleAccountDir:
		canView = p.Status == models.StatusProcessing || p.Status == models.StatusClosed
	default:
		canView = true
	}

	if !canView {
		http.Error(w, "无权查看该单据", http.StatusForbidden)
		return
	}

	var schedule models.MediaSchedule
	database.DB.QueryRow(`SELECT id, media_plan_id, platform, start_date, end_date, ad_slots, summary
		FROM media_schedules WHERE media_plan_id = ? LIMIT 1`, id).Scan(
		&schedule.ID, &schedule.MediaPlanID, &schedule.Platform,
		&schedule.StartDate, &schedule.EndDate, &schedule.AdSlots, &schedule.Summary)

	var budget models.BudgetCheck
	database.DB.QueryRow(`SELECT id, media_plan_id, planned_budget, actual_budget, variance, summary
		FROM budget_checks WHERE media_plan_id = ? LIMIT 1`, id).Scan(
		&budget.ID, &budget.MediaPlanID, &budget.PlannedBudget,
		&budget.ActualBudget, &budget.Variance, &budget.Summary)

	var effect models.EffectReview
	database.DB.QueryRow(`SELECT id, media_plan_id, impressions, click_rate, conversion_rate, summary
		FROM effect_reviews WHERE media_plan_id = ? LIMIT 1`, id).Scan(
		&effect.ID, &effect.MediaPlanID, &effect.Impressions,
		&effect.ClickRate, &effect.ConversionRate, &effect.Summary)

	attachRows, _ := database.DB.Query(`SELECT id, media_plan_id, file_name, file_type, file_size, uploaded_by, uploaded_at
		FROM attachments WHERE media_plan_id = ? ORDER BY uploaded_at DESC`, id)
	attachments := make([]*models.Attachment, 0)
	defer attachRows.Close()
	for attachRows.Next() {
		var a models.Attachment
		if attachRows.Scan(&a.ID, &a.MediaPlanID, &a.FileName, &a.FileType,
			&a.FileSize, &a.UploadedBy, &a.UploadedAt) == nil {
			attachments = append(attachments, &a)
		}
	}

	trackRows, _ := database.DB.Query(`SELECT id, media_plan_id, operator_id, operator_name, action, remark, from_status, to_status, created_at
		FROM processing_tracks WHERE media_plan_id = ? ORDER BY created_at DESC`, id)
	tracks := make([]*models.ProcessingTrack, 0)
	defer trackRows.Close()
	for trackRows.Next() {
		var t models.ProcessingTrack
		if trackRows.Scan(&t.ID, &t.MediaPlanID, &t.OperatorID, &t.OperatorName,
			&t.Action, &t.Remark, &t.FromStatus, &t.ToStatus, &t.CreatedAt) == nil {
			tracks = append(tracks, &t)
		}
	}

	corrRows, _ := database.DB.Query(`SELECT id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at
		FROM correction_records WHERE media_plan_id = ? ORDER BY created_at DESC`, id)
	corrections := make([]*models.CorrectionRecord, 0)
	defer corrRows.Close()
	for corrRows.Next() {
		var c models.CorrectionRecord
		if corrRows.Scan(&c.ID, &c.MediaPlanID, &c.OperatorID, &c.OperatorName,
			&c.Reason, &c.Content, &c.RejectSource, &c.IsFinal, &c.CreatedAt) == nil {
			corrections = append(corrections, &c)
		}
	}

	result := map[string]interface{}{
		"plan":        p,
		"schedule":    schedule,
		"budget":      budget,
		"effect":      effect,
		"attachments": attachments,
		"tracks":      tracks,
		"corrections": corrections,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func CreateMediaPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleClientExec {
		http.Error(w, "只有客户执行可以创建媒介计划单", http.StatusForbidden)
		return
	}

	var req models.CreateMediaPlanRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "参数错误", http.StatusBadRequest)
		return
	}

	if req.Title == "" || req.ClientName == "" {
		http.Error(w, "标题和客户名称不能为空", http.StatusBadRequest)
		return
	}

	id := uuid.New().String()
	deadline, _ := time.Parse(time.RFC3339, req.Deadline)
	now := time.Now()

	_, err := database.DB.Exec(`INSERT INTO media_plans
		(id, title, client_name, description, status, total_budget, deadline, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, req.Title, req.ClientName, req.Description, models.StatusPendingDispatch,
		req.TotalBudget, deadline, user.UserID, now, now)

	if err != nil {
		http.Error(w, "创建失败: "+err.Error(), http.StatusInternalServerError)
		return
	}

	addTrack(id, user.UserID, user.Name, "创建媒介计划单", "客户执行发起", "", models.StatusPendingDispatch)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"id": id})
}

func DispatchPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleCreativeDir {
		http.Error(w, "只有创意主管可以派发处理", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	var plan models.MediaPlan
	var needCorrection sql.NullBool
	row := database.DB.QueryRow("SELECT id, status, need_correction FROM media_plans WHERE id = ?", id)
	err := row.Scan(&plan.ID, &plan.Status, &needCorrection)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if plan.Status != models.StatusPendingDispatch {
		http.Error(w, "当前状态不能派发", http.StatusBadRequest)
		return
	}
	if needCorrection.Valid && needCorrection.Bool {
		http.Error(w, "该单据正在补正中，需先完成补正后再派发", http.StatusBadRequest)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(`UPDATE media_plans SET status = ?, assignee = ?, updated_at = ? WHERE id = ?`,
		models.StatusProcessing, user.UserID, now, id)
	if err != nil {
		http.Error(w, "派发失败", http.StatusInternalServerError)
		return
	}

	addTrack(id, user.UserID, user.Name, "派发并开始处理", "创意主管领取处理",
		models.StatusPendingDispatch, models.StatusProcessing)

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"派发成功"}`))
}

func ProcessPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleCreativeDir {
		http.Error(w, "只有创意主管可以处理", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	var req models.ProcessPlanRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "参数错误", http.StatusBadRequest)
		return
	}

	var status, assignee string
	var needCorrection sql.NullBool
	var rejectSource sql.NullString
	row := database.DB.QueryRow("SELECT status, assignee, need_correction, reject_source FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status, &assignee, &needCorrection, &rejectSource)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusProcessing || assignee != user.UserID {
		http.Error(w, "无权处理该单据", http.StatusForbidden)
		return
	}
	if needCorrection.Valid && needCorrection.Bool {
		if rejectSource.Valid && rejectSource.String == models.RejectSourceDirectorReject {
			http.Error(w, "该单据为客户总监复核驳回，需执行「重新处理」操作", http.StatusBadRequest)
			return
		}
		if rejectSource.Valid && rejectSource.String == models.RejectSourceCreativeReturn {
			http.Error(w, "该单据正在待客户执行补正，不能处理", http.StatusBadRequest)
			return
		}
		http.Error(w, "该单据处于待补正状态，不能处理", http.StatusBadRequest)
		return
	}

	now := time.Now()

	if req.Action == "return_correction" {
		if req.Remark == "" {
			http.Error(w, "退回补正原因不能为空", http.StatusBadRequest)
			return
		}
		_, err = database.DB.Exec(`UPDATE media_plans
			SET status = ?, need_correction = 1, last_correction = ?, reject_source = ?, updated_at = ? WHERE id = ?`,
			models.StatusPendingDispatch, req.Remark, models.RejectSourceCreativeReturn, now, id)

		addTrack(id, user.UserID, user.Name, "退回补正", req.Remark,
			models.StatusProcessing, models.StatusPendingDispatch)

		corrID := uuid.New().String()
		database.DB.Exec(`INSERT INTO correction_records
			(id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			corrID, id, user.UserID, user.Name, "退回补正", req.Remark, models.RejectSourceCreativeReturn, false, now)

	} else if req.Action == "submit_review" {
		if req.Outcome == "" {
			http.Error(w, "处理结果不能为空", http.StatusBadRequest)
			return
		}
		_, err = database.DB.Exec(`UPDATE media_plans
			SET outcome = ?, status = ?, updated_at = ? WHERE id = ?`,
			req.Outcome, models.StatusProcessing, now, id)

		addTrack(id, user.UserID, user.Name, "处理完成提交复核", req.Remark,
			models.StatusProcessing, models.StatusProcessing)
	}

	if err != nil {
		http.Error(w, "操作失败: "+err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"操作成功"}`))
}

func SubmitCorrection(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleClientExec {
		http.Error(w, "只有客户执行可以补正", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	var req models.CorrectionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "参数错误", http.StatusBadRequest)
		return
	}
	if req.Reason == "" || req.Content == "" {
		http.Error(w, "原因和内容不能为空", http.StatusBadRequest)
		return
	}

	var createdBy, status string
	var rejectSource sql.NullString
	var needCorrection sql.NullBool
	row := database.DB.QueryRow("SELECT created_by, status, reject_source, need_correction FROM media_plans WHERE id = ?", id)
	err := row.Scan(&createdBy, &status, &rejectSource, &needCorrection)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if createdBy != user.UserID {
		http.Error(w, "只能补正自己创建的单据", http.StatusForbidden)
		return
	}
	if status != models.StatusPendingDispatch {
		http.Error(w, "当前状态不能补正", http.StatusBadRequest)
		return
	}
	if !needCorrection.Valid || !needCorrection.Bool {
		http.Error(w, "该单据无需补正", http.StatusBadRequest)
		return
	}
	if !rejectSource.Valid || rejectSource.String != models.RejectSourceCreativeReturn {
		http.Error(w, "该单据不是创意主管退回补正，不能执行客户补正", http.StatusBadRequest)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(`UPDATE media_plans SET need_correction = 0, last_correction = '', reject_source = '', updated_at = ? WHERE id = ?`,
		now, id)
	if err != nil {
		http.Error(w, "补正失败", http.StatusInternalServerError)
		return
	}

	corrID := uuid.New().String()
	database.DB.Exec(`INSERT INTO correction_records
		(id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		corrID, id, user.UserID, user.Name, req.Reason, req.Content, models.RejectSourceCreativeReturn, true, now)

	addTrack(id, user.UserID, user.Name, "补正提交", req.Reason+": "+req.Content, "", "")

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"补正成功"}`))
}

func ReProcessPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleCreativeDir {
		http.Error(w, "只有创意主管可以重新处理", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	var req models.ProcessPlanRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "参数错误", http.StatusBadRequest)
		return
	}
	if req.Remark == "" {
		req.Remark = "创意主管重新处理"
	}

	var status, assignee string
	var rejectSource sql.NullString
	var needCorrection sql.NullBool
	row := database.DB.QueryRow("SELECT status, assignee, reject_source, need_correction FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status, &assignee, &rejectSource, &needCorrection)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusProcessing || assignee != user.UserID {
		http.Error(w, "无权处理该单据", http.StatusForbidden)
		return
	}
	if !rejectSource.Valid || rejectSource.String != models.RejectSourceDirectorReject {
		http.Error(w, "该单据不是客户总监复核驳回，无需重新处理", http.StatusBadRequest)
		return
	}
	if !needCorrection.Valid || !needCorrection.Bool {
		http.Error(w, "该单据无需重新处理", http.StatusBadRequest)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(`UPDATE media_plans
		SET need_correction = 0, last_correction = '', reject_source = '', updated_at = ? WHERE id = ?`,
		now, id)
	if err != nil {
		http.Error(w, "重新处理失败", http.StatusInternalServerError)
		return
	}

	corrID := uuid.New().String()
	database.DB.Exec(`INSERT INTO correction_records
		(id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		corrID, id, user.UserID, user.Name, "重新处理", req.Remark, models.RejectSourceDirectorReject, true, now)

	addTrack(id, user.UserID, user.Name, "重新处理", req.Remark,
		models.StatusProcessing, models.StatusProcessing)

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"重新处理成功"}`))
}

func ReviewPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleAccountDir {
		http.Error(w, "只有客户总监可以复核", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	action := chi.URLParam(r, "action")

	var status string
	var needCorrection sql.NullBool
	var rejectSource sql.NullString
	row := database.DB.QueryRow("SELECT status, need_correction, reject_source FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status, &needCorrection, &rejectSource)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusProcessing {
		http.Error(w, "当前状态不能复核", http.StatusBadRequest)
		return
	}
	if needCorrection.Valid && needCorrection.Bool {
		if rejectSource.Valid && rejectSource.String == models.RejectSourceDirectorReject {
			http.Error(w, "该单据已被驳回，需由创意主管重新处理后才能再次复核", http.StatusBadRequest)
			return
		}
		if rejectSource.Valid && rejectSource.String == models.RejectSourceCreativeReturn {
			http.Error(w, "该单据正在待客户执行补正，不能复核", http.StatusBadRequest)
			return
		}
		http.Error(w, "该单据处于待补正状态，不能复核", http.StatusBadRequest)
		return
	}

	var reqBody struct {
		Remark string `json:"remark"`
	}
	json.NewDecoder(r.Body).Decode(&reqBody)
	rejectReason := reqBody.Remark

	now := time.Now()

	if action == "approve" {
		closedAt := now
		_, err = database.DB.Exec(`UPDATE media_plans
			SET status = ?, reviewer = ?, closed_at = ?, updated_at = ? WHERE id = ?`,
			models.StatusClosed, user.UserID, closedAt, now, id)

		addTrack(id, user.UserID, user.Name, "复核通过并归档", "客户总监复核通过",
			models.StatusProcessing, models.StatusClosed)
	} else if action == "reject" {
		if rejectReason == "" {
			http.Error(w, "驳回原因不能为空", http.StatusBadRequest)
			return
		}
		_, err = database.DB.Exec(`UPDATE media_plans
			SET need_correction = 1, last_correction = ?, reject_source = ?, updated_at = ? WHERE id = ?`,
			rejectReason, models.RejectSourceDirectorReject, now, id)

		addTrack(id, user.UserID, user.Name, "复核驳回", rejectReason,
			models.StatusProcessing, models.StatusProcessing)

		corrID := uuid.New().String()
		database.DB.Exec(`INSERT INTO correction_records
			(id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			corrID, id, user.UserID, user.Name, "复核驳回", rejectReason, models.RejectSourceDirectorReject, false, now)
	}

	if err != nil {
		http.Error(w, "操作失败", http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"复核操作成功"}`))
}

func BatchDispatch(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleCreativeDir {
		http.Error(w, "只有创意主管可以批量操作", http.StatusForbidden)
		return
	}

	var req models.BatchActionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "参数错误", http.StatusBadRequest)
		return
	}

	successCount := 0
	failedIDs := make([]string, 0)

	for _, id := range req.IDs {
		var status string
		var isOverdue sql.NullBool
		var needCorrection sql.NullBool
		row := database.DB.QueryRow("SELECT status, is_overdue, need_correction FROM media_plans WHERE id = ?", id)
		err := row.Scan(&status, &isOverdue, &needCorrection)
		if err != nil {
			failedIDs = append(failedIDs, id)
			continue
		}
		if status != models.StatusPendingDispatch {
			failedIDs = append(failedIDs, id)
			continue
		}
		if isOverdue.Valid && isOverdue.Bool {
			failedIDs = append(failedIDs, id)
			continue
		}
		if needCorrection.Valid && needCorrection.Bool {
			failedIDs = append(failedIDs, id)
			continue
		}

		now := time.Now()
		_, err = database.DB.Exec(`UPDATE media_plans SET status = ?, assignee = ?, updated_at = ? WHERE id = ?`,
			models.StatusProcessing, user.UserID, now, id)
		if err == nil {
			addTrack(id, user.UserID, user.Name, "批量派发处理", req.Remark,
				models.StatusPendingDispatch, models.StatusProcessing)
			successCount++
		} else {
			failedIDs = append(failedIDs, id)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success_count": successCount,
		"failed_ids":    failedIDs,
	})
}

func GetScheduleDetail(w http.ResponseWriter, r *http.Request) {
	planID := chi.URLParam(r, "planId")
	var schedule models.MediaSchedule
	err := database.DB.QueryRow(`SELECT id, media_plan_id, platform, start_date, end_date, ad_slots, summary
		FROM media_schedules WHERE media_plan_id = ? LIMIT 1`, planID).Scan(
		&schedule.ID, &schedule.MediaPlanID, &schedule.Platform,
		&schedule.StartDate, &schedule.EndDate, &schedule.AdSlots, &schedule.Summary)

	if err == sql.ErrNoRows {
		http.Error(w, "排期不存在", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(schedule)
}

func GetBudgetDetail(w http.ResponseWriter, r *http.Request) {
	planID := chi.URLParam(r, "planId")
	var budget models.BudgetCheck
	err := database.DB.QueryRow(`SELECT id, media_plan_id, planned_budget, actual_budget, variance, summary
		FROM budget_checks WHERE media_plan_id = ? LIMIT 1`, planID).Scan(
		&budget.ID, &budget.MediaPlanID, &budget.PlannedBudget,
		&budget.ActualBudget, &budget.Variance, &budget.Summary)

	if err == sql.ErrNoRows {
		http.Error(w, "预算核对不存在", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(budget)
}

func GetEffectDetail(w http.ResponseWriter, r *http.Request) {
	planID := chi.URLParam(r, "planId")
	var effect models.EffectReview
	err := database.DB.QueryRow(`SELECT id, media_plan_id, impressions, click_rate, conversion_rate, summary
		FROM effect_reviews WHERE media_plan_id = ? LIMIT 1`, planID).Scan(
		&effect.ID, &effect.MediaPlanID, &effect.Impressions,
		&effect.ClickRate, &effect.ConversionRate, &effect.Summary)

	if err == sql.ErrNoRows {
		http.Error(w, "效果复盘不存在", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(effect)
}

func GetPlanSummaries(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)

	var query string
	var args []interface{}

	switch user.Role {
	case models.RoleClientExec:
		query = `SELECT id, title, client_name, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE created_by = ? ORDER BY updated_at DESC LIMIT 6`
		args = append(args, user.UserID)
	case models.RoleCreativeDir:
		query = `SELECT id, title, client_name, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE (assignee = ? OR status = '待派发') ORDER BY updated_at DESC LIMIT 6`
		args = append(args, user.UserID)
	case models.RoleAccountDir:
		query = `SELECT id, title, client_name, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans WHERE status IN ('处理中','已关闭') ORDER BY updated_at DESC LIMIT 6`
	default:
		query = `SELECT id, title, client_name, status, outcome, total_budget, deadline,
			created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			created_at, updated_at, closed_at
			FROM media_plans ORDER BY updated_at DESC LIMIT 6`
	}

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type SummaryItem struct {
		Plan     *models.MediaPlan     `json:"plan"`
		Schedule *models.MediaSchedule `json:"schedule"`
		Budget   *models.BudgetCheck   `json:"budget"`
		Effect   *models.EffectReview  `json:"effect"`
	}

	summaries := make([]*SummaryItem, 0)
	for rows.Next() {
		p, err := scanMediaPlan(rows)
		if err != nil {
			continue
		}

		item := &SummaryItem{Plan: p}

		var sched models.MediaSchedule
		err = database.DB.QueryRow(`SELECT id, media_plan_id, platform, start_date, end_date, ad_slots, summary
			FROM media_schedules WHERE media_plan_id = ? LIMIT 1`, p.ID).Scan(
			&sched.ID, &sched.MediaPlanID, &sched.Platform,
			&sched.StartDate, &sched.EndDate, &sched.AdSlots, &sched.Summary)
		if err == nil {
			item.Schedule = &sched
		}

		var budget models.BudgetCheck
		err = database.DB.QueryRow(`SELECT id, media_plan_id, planned_budget, actual_budget, variance, summary
			FROM budget_checks WHERE media_plan_id = ? LIMIT 1`, p.ID).Scan(
			&budget.ID, &budget.MediaPlanID, &budget.PlannedBudget,
			&budget.ActualBudget, &budget.Variance, &budget.Summary)
		if err == nil {
			item.Budget = &budget
		}

		var effect models.EffectReview
		err = database.DB.QueryRow(`SELECT id, media_plan_id, impressions, click_rate, conversion_rate, summary
			FROM effect_reviews WHERE media_plan_id = ? LIMIT 1`, p.ID).Scan(
			&effect.ID, &effect.MediaPlanID, &effect.Impressions,
			&effect.ClickRate, &effect.ConversionRate, &effect.Summary)
		if err == nil {
			item.Effect = &effect
		}

		summaries = append(summaries, item)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(summaries)
}
