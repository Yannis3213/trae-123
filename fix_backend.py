import re

with open('/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-1/backend/internal/handlers/mediaplan.go', 'r') as f:
    content = f.read()

# 1. 修改 DispatchPlan 接口
dispatch_old_pattern = r'func DispatchPlan\(w http\.ResponseWriter, r \*http\.Request\) \{[^}]+\n\}'
dispatch_new = '''func DispatchPlan(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user.Role != models.RoleCreativeDir {
		http.Error(w, "只有创意主管可以派发处理", http.StatusForbidden)
		return
	}

	id := chi.URLParam(r, "id")
	var status string
	var needCorrection sql.NullBool
	var rejectSource sql.NullString
	row := database.DB.QueryRow("SELECT status, need_correction, reject_source FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status, &needCorrection, &rejectSource)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusPendingDispatch {
		http.Error(w, "当前状态不能派发", http.StatusBadRequest)
		return
	}
	if needCorrection.Valid && needCorrection.Bool {
		http.Error(w, "该单据需要补正，不能直接派发", http.StatusBadRequest)
		return
	}
	if rejectSource.Valid && rejectSource.String != "" {
		http.Error(w, "该单据存在待处理标记，不能直接派发", http.StatusBadRequest)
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
}'''

content = re.sub(dispatch_old_pattern, dispatch_new, content, count=1)

# 2. 修改 ProcessPlan 接口 - 只替换查询和校验部分
process_check_old = '''	var status, assignee string
	row := database.DB.QueryRow("SELECT status, assignee FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status, &assignee)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusProcessing || assignee != user.UserID {
		http.Error(w, "无权处理该单据", http.StatusForbidden)
		return
	}'''

process_check_new = '''	var status, assignee string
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
		http.Error(w, "该单据需要重新处理，不能直接提交", http.StatusBadRequest)
		return
	}
	if rejectSource.Valid && rejectSource.String != "" {
		http.Error(w, "该单据存在待处理标记，请先完成重新处理", http.StatusBadRequest)
		return
	}'''

content = content.replace(process_check_old, process_check_new)

# 3. 修改 SubmitCorrection 接口 - 只替换查询和校验部分
correction_check_old = '''	var createdBy string
	var rejectSource sql.NullString
	row := database.DB.QueryRow("SELECT created_by, reject_source FROM media_plans WHERE id = ?", id)
	err := row.Scan(&createdBy, &rejectSource)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if createdBy != user.UserID {
		http.Error(w, "只能补正自己创建的单据", http.StatusForbidden)
		return
	}
	if rejectSource.Valid && rejectSource.String == models.RejectSourceDirectorReject {
		http.Error(w, "该单据为客户总监复核驳回，需由创意主管重新处理", http.StatusForbidden)
		return
	}'''

correction_check_new = '''	var createdBy string
	var needCorrection sql.NullBool
	var rejectSource sql.NullString
	row := database.DB.QueryRow("SELECT created_by, need_correction, reject_source FROM media_plans WHERE id = ?", id)
	err := row.Scan(&createdBy, &needCorrection, &rejectSource)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if createdBy != user.UserID {
		http.Error(w, "只能补正自己创建的单据", http.StatusForbidden)
		return
	}
	if !needCorrection.Valid || !needCorrection.Bool {
		http.Error(w, "该单据无需补正", http.StatusBadRequest)
		return
	}
	if !rejectSource.Valid || rejectSource.String != models.RejectSourceCreativeReturn {
		http.Error(w, "该单据不是创意主管退回补正，客户执行无权处理", http.StatusForbidden)
		return
	}'''

content = content.replace(correction_check_old, correction_check_new)

# 4. 修改 ReviewPlan 接口 - 只替换查询和校验部分
review_check_old = '''	var status string
	row := database.DB.QueryRow("SELECT status FROM media_plans WHERE id = ?", id)
	err := row.Scan(&status)
	if err != nil {
		http.Error(w, "单据不存在", http.StatusNotFound)
		return
	}
	if status != models.StatusProcessing {
		http.Error(w, "当前状态不能复核", http.StatusBadRequest)
		return
	}'''

review_check_new = '''	var status string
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
		http.Error(w, "该单据需要重新处理，不能直接复核", http.StatusBadRequest)
		return
	}
	if rejectSource.Valid && rejectSource.String != "" {
		http.Error(w, "该单据存在待处理标记，请先完成重新处理", http.StatusBadRequest)
		return
	}'''

content = content.replace(review_check_old, review_check_new)

# 5. 修改 BatchDispatch 接口 - 只替换查询和校验部分
batch_check_old = '''		var status string
		var isOverdue sql.NullBool
		row := database.DB.QueryRow("SELECT status, is_overdue FROM media_plans WHERE id = ?", id)
		err := row.Scan(&status, &isOverdue)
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
		}'''

batch_check_new = '''		var status string
		var isOverdue sql.NullBool
		var needCorrection sql.NullBool
		var rejectSource sql.NullString
		row := database.DB.QueryRow("SELECT status, is_overdue, need_correction, reject_source FROM media_plans WHERE id = ?", id)
		err := row.Scan(&status, &isOverdue, &needCorrection, &rejectSource)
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
		if rejectSource.Valid && rejectSource.String != "" {
			failedIDs = append(failedIDs, id)
			continue
		}'''

content = content.replace(batch_check_old, batch_check_new)

with open('/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-1/backend/internal/handlers/mediaplan.go', 'w') as f:
    f.write(content)

print("修改完成")
