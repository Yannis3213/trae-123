package handlers

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"first-inspection-system/config"
	"first-inspection-system/database"
	"first-inspection-system/middleware"
	"first-inspection-system/models"
)

func hashPassword(pwd string) string {
	h, _ := bcrypt.GenerateFromPassword([]byte(pwd), bcrypt.DefaultCost)
	return string(h)
}

func checkPassword(hashed, plain string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hashed), []byte(plain)) == nil
}

func Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, password, real_name, role FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.RealName, &user.Role)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			middleware.JSONResponse(w, http.StatusUnauthorized, "账号或密码错误", nil)
		} else {
			middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		}
		return
	}
	if !checkPassword(user.Password, req.Password) {
		middleware.JSONResponse(w, http.StatusUnauthorized, "账号或密码错误", nil)
		return
	}
	token, err := middleware.GenerateToken(user)
	if err != nil {
		middleware.JSONResponse(w, http.StatusInternalServerError, "生成Token失败", nil)
		return
	}
	middleware.JSONResponse(w, http.StatusOK, "登录成功", models.LoginResponse{Token: token, User: user})
}

func CurrentUser(w http.ResponseWriter, r *http.Request) {
	user, ok := middleware.GetCurrentUser(r)
	if !ok {
		middleware.JSONResponse(w, http.StatusUnauthorized, "未登录", nil)
		return
	}
	var fullUser models.User
	database.DB.QueryRow(
		"SELECT id, username, real_name, role, create_at FROM users WHERE id = ?", user.ID,
	).Scan(&fullUser.ID, &fullUser.Username, &fullUser.RealName, &fullUser.Role, &fullUser.CreateAt)
	middleware.JSONResponse(w, http.StatusOK, "success", fullUser)
}

func ListUsers(w http.ResponseWriter, r *http.Request) {
	role := r.URL.Query().Get("role")
	var rows *sql.Rows
	var err error
	if role != "" {
		rows, err = database.DB.Query(
			"SELECT id, username, real_name, role, create_at FROM users WHERE role = ? ORDER BY create_at", role,
		)
	} else {
		rows, err = database.DB.Query(
			"SELECT id, username, real_name, role, create_at FROM users ORDER BY create_at",
		)
	}
	if err != nil {
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	defer rows.Close()
	users := make([]models.User, 0)
	for rows.Next() {
		var u models.User
		rows.Scan(&u.ID, &u.Username, &u.RealName, &u.Role, &u.CreateAt)
		users = append(users, u)
	}
	middleware.JSONResponse(w, http.StatusOK, "success", users)
}

func calcWarningLevel(deadline time.Time) config.WarningLevel {
	now := time.Now()
	if now.After(deadline) {
		return config.WarningOverdue
	}
	diff := deadline.Sub(now)
	if diff < 24*time.Hour {
		return config.WarningApproach
	}
	return config.WarningNormal
}

type rowScanner interface {
	Scan(dest ...interface{}) error
}

func scanInspectionBase(sc rowScanner) (models.FirstInspection, error) {
	var insp models.FirstInspection
	var deadline sql.NullTime
	var archivedAt sql.NullTime
	var handlerID, handler sql.NullString
	var inspResult, defectDesc sql.NullString

	err := sc.Scan(
		&insp.ID, &insp.InspectionNo, &insp.MaterialCode, &insp.MaterialName,
		&insp.Spec, &insp.BatchNo, &insp.Quantity, &insp.ProductionLine,
		&insp.WorkOrderNo, &insp.Status, &handlerID, &handler,
		&insp.InitiatorID, &insp.InitiatorName, &insp.InitiateTime, &deadline,
		&insp.Version, &inspResult, &defectDesc, &insp.IsArchived, &archivedAt,
		&insp.CreateAt, &insp.UpdateAt,
	)
	if err != nil {
		return insp, err
	}
	if deadline.Valid {
		insp.Deadline = deadline.Time
		insp.WarningLevel = calcWarningLevel(insp.Deadline)
	}
	if handlerID.Valid {
		insp.CurrentHandlerID = handlerID.String
	}
	if handler.Valid {
		insp.CurrentHandler = handler.String
	}
	if inspResult.Valid {
		insp.InspectionResult = inspResult.String
	}
	if defectDesc.Valid {
		insp.DefectDescription = defectDesc.String
	}
	if archivedAt.Valid {
		insp.ArchivedAt = &archivedAt.Time
	}
	return insp, nil
}

func scanInspection(rows *sql.Rows) (models.FirstInspection, error) {
	return scanInspectionBase(rows)
}

func loadAssociations(insp *models.FirstInspection) {
	attRows, _ := database.DB.Query(
		"SELECT id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, uploaded_at, evidence_type FROM attachments WHERE inspection_id = ? ORDER BY uploaded_at DESC",
		insp.ID,
	)
	if attRows != nil {
		defer attRows.Close()
		for attRows.Next() {
			var a models.Attachment
			attRows.Scan(&a.ID, &a.InspectionID, &a.FileName, &a.FileType, &a.FileSize, &a.FileURL, &a.UploadedBy, &a.UploadedAt, &a.EvidenceType)
			insp.Attachments = append(insp.Attachments, a)
		}
	}
	exRows, _ := database.DB.Query(
		"SELECT id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at, resolved, resolved_by, resolved_at FROM exception_reasons WHERE inspection_id = ? ORDER BY reported_at DESC",
		insp.ID,
	)
	if exRows != nil {
		defer exRows.Close()
		for exRows.Next() {
			var e models.ExceptionReason
			var rb sql.NullString
			var rat sql.NullTime
			exRows.Scan(&e.ID, &e.InspectionID, &e.ReasonCode, &e.ReasonDesc, &e.Category, &e.ReportedBy, &e.ReportedAt, &e.Resolved, &rb, &rat)
			if rb.Valid {
				e.ResolvedBy = rb.String
			}
			if rat.Valid {
				e.ResolvedAt = rat.Time
			}
			insp.Exceptions = append(insp.Exceptions, e)
		}
	}
	arRows, _ := database.DB.Query(
		"SELECT id, inspection_id, remark, operator_id, operator_name, create_at FROM audit_remarks WHERE inspection_id = ? ORDER BY create_at DESC",
		insp.ID,
	)
	if arRows != nil {
		defer arRows.Close()
		for arRows.Next() {
			var a models.AuditRemark
			arRows.Scan(&a.ID, &a.InspectionID, &a.Remark, &a.OperatorID, &a.OperatorName, &a.CreateAt)
			insp.AuditRemarks = append(insp.AuditRemarks, a)
		}
	}
	prRows, _ := database.DB.Query(
		"SELECT id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role, process_opinion, deadline, handler_id, handler_name, create_at, exception_flag, exception_desc FROM process_records WHERE inspection_id = ? ORDER BY create_at DESC",
		insp.ID,
	)
	if prRows != nil {
		defer prRows.Close()
		for prRows.Next() {
			var p models.ProcessRecord
			var d sql.NullTime
			var hid, hname, opinion, edesc sql.NullString
			prRows.Scan(&p.ID, &p.InspectionID, &p.Action, &p.FromStatus, &p.ToStatus,
				&p.OperatorID, &p.OperatorName, &p.OperatorRole, &opinion, &d, &hid, &hname, &p.CreateAt, &p.ExceptionFlag, &edesc)
			if d.Valid {
				p.Deadline = &d.Time
			}
			if hid.Valid {
				p.HandlerID = hid.String
			}
			if hname.Valid {
				p.HandlerName = hname.String
			}
			if opinion.Valid {
				p.ProcessOpinion = opinion.String
			}
			if edesc.Valid {
				p.ExceptionDesc = edesc.String
			}
			insp.ProcessRecords = append(insp.ProcessRecords, p)
		}
	}
}

func CreateInspection(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	if user.Role != config.RoleMaterialStaff {
		middleware.JSONResponse(w, http.StatusForbidden, "仅物料员可发起首检记录登记", nil)
		return
	}
	var insp models.FirstInspection
	if err := json.NewDecoder(r.Body).Decode(&insp); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	if insp.MaterialCode == "" || insp.MaterialName == "" || insp.BatchNo == "" {
		middleware.JSONResponse(w, http.StatusBadRequest, "物料编码、物料名称、批次号必填", nil)
		return
	}
	id := uuid.New().String()
	no := "FJ" + time.Now().Format("20060102") + "-" + uuid.New().String()[:6]
	deadline := insp.Deadline
	if deadline.IsZero() {
		deadline = time.Now().Add(48 * time.Hour)
	}
	tx, _ := database.DB.Begin()
	_, err := tx.Exec(`
		INSERT INTO first_inspections
		(id, inspection_no, material_code, material_name, spec, batch_no, quantity, production_line, work_order_no,
		 status, initiator_id, initiator_name, initiate_time, deadline, version)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
		id, no, insp.MaterialCode, insp.MaterialName, insp.Spec, insp.BatchNo,
		insp.Quantity, insp.ProductionLine, insp.WorkOrderNo, config.StatusPendingVerify,
		user.ID, user.RealName, time.Now(), deadline,
	)
	if err != nil {
		tx.Rollback()
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	_, err = tx.Exec(`
		INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role, process_opinion, create_at)
		VALUES (?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), id, "initiate", "", config.StatusPendingVerify,
		user.ID, user.RealName, user.Role, "物料员发起首检登记", time.Now(),
	)
	if err != nil {
		tx.Rollback()
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	for _, att := range insp.Attachments {
		aid := uuid.New().String()
		_, err = tx.Exec(`
			INSERT INTO attachments(id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, evidence_type)
			VALUES (?,?,?,?,?,?,?,?)`,
			aid, id, att.FileName, att.FileType, att.FileSize, att.FileURL, user.ID, att.EvidenceType,
		)
	}
	tx.Commit()
	middleware.JSONResponse(w, http.StatusCreated, "登记成功", map[string]string{"id": id, "inspection_no": no})
}

func ListInspections(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	query := r.URL.Query()
	status := query.Get("status")
	warning := query.Get("warning_level")
	keyword := query.Get("keyword")
	initiatorID := query.Get("initiator_id")
	handlerID := query.Get("handler_id")
	materialCode := query.Get("material_code")
	prodLine := query.Get("production_line")

	var myHandler string
	if user.Role == config.RoleQualityEngineer || user.Role == config.RoleProductionMgr {
		myHandler = user.ID
	}

	sql := `SELECT id, inspection_no, material_code, material_name, spec, batch_no, quantity, production_line,
		work_order_no, status, current_handler_id, current_handler, initiator_id, initiator_name, initiate_time,
		deadline, version, inspection_result, defect_description, is_archived, archived_at, create_at, update_at
		FROM first_inspections WHERE 1=1`
	args := []interface{}{}

	if status != "" {
		sql += " AND status = ?"
		args = append(args, status)
	}
	if warning != "" {
		now := time.Now()
		switch warning {
		case "overdue":
			sql += " AND deadline < ?"
			args = append(args, now)
		case "approaching":
			sql += " AND deadline >= ? AND deadline < ?"
			args = append(args, now, now.Add(24*time.Hour))
		case "normal":
			sql += " AND deadline >= ?"
			args = append(args, now.Add(24*time.Hour))
		}
	}
	if keyword != "" {
		sql += " AND (inspection_no LIKE ? OR material_name LIKE ? OR batch_no LIKE ?)"
		k := "%" + keyword + "%"
		args = append(args, k, k, k)
	}
	if initiatorID != "" {
		sql += " AND initiator_id = ?"
		args = append(args, initiatorID)
	}
	if handlerID != "" {
		sql += " AND current_handler_id = ?"
		args = append(args, handlerID)
	} else if myHandler != "" {
		sql += " AND (current_handler_id = ? OR status = 'pending_verify')"
		args = append(args, myHandler)
	}
	if materialCode != "" {
		sql += " AND material_code LIKE ?"
		args = append(args, "%"+materialCode+"%")
	}
	if prodLine != "" {
		sql += " AND production_line LIKE ?"
		args = append(args, "%"+prodLine+"%")
	}

	countSQL := "SELECT COUNT(*) FROM (" + sql + ")"
	var total int64
	database.DB.QueryRow(countSQL, args...).Scan(&total)

	sql += " ORDER BY create_at DESC LIMIT ? OFFSET ?"
	page := 1
	size := 20
	if p := query.Get("page"); p != "" {
		var pi int
		if json.Unmarshal([]byte(p), &pi) == nil && pi > 0 {
			page = pi
		}
	}
	if s := query.Get("size"); s != "" {
		var si int
		if json.Unmarshal([]byte(s), &si) == nil && si > 0 {
			size = si
		}
	}
	args = append(args, size, (page-1)*size)

	rows, err := database.DB.Query(sql, args...)
	if err != nil {
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	defer rows.Close()
	list := make([]models.FirstInspection, 0)
	for rows.Next() {
		if insp, err := scanInspection(rows); err == nil {
			list = append(list, insp)
		}
	}
	middleware.JSONResponse(w, http.StatusOK, "success", models.PaginationResult{
		Total: total, List: list, Page: page, Size: size,
	})
}

func GetInspection(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	row := database.DB.QueryRow(`SELECT id, inspection_no, material_code, material_name, spec, batch_no, quantity, production_line,
		work_order_no, status, current_handler_id, current_handler, initiator_id, initiator_name, initiate_time,
		deadline, version, inspection_result, defect_description, is_archived, archived_at, create_at, update_at
		FROM first_inspections WHERE id = ?`, id)
	insp, err := scanInspectionBase(row)
	if err != nil {
		middleware.JSONResponse(w, http.StatusNotFound, "记录不存在", nil)
		return
	}
	loadAssociations(&insp)
	middleware.JSONResponse(w, http.StatusOK, "success", insp)
}

func validateTransition(user models.User, currentStatus config.InspectionStatus, action string) (config.InspectionStatus, bool) {
	switch action {
	case "submit_verify":
		if user.Role != config.RoleMaterialStaff {
			return "", false
		}
		if currentStatus != config.StatusPendingVerify && currentStatus != config.StatusVerifyFailed {
			return "", false
		}
		return config.StatusPendingVerify, true
	case "process_verify":
		if user.Role != config.RoleQualityEngineer {
			return "", false
		}
		if currentStatus != config.StatusPendingVerify {
			return "", false
		}
		return config.StatusVerifyCompleted, true
	case "reject_verify":
		if user.Role != config.RoleQualityEngineer {
			return "", false
		}
		if currentStatus != config.StatusPendingVerify {
			return "", false
		}
		return config.StatusVerifyFailed, true
	case "confirm_archive":
		if user.Role != config.RoleProductionMgr {
			return "", false
		}
		if currentStatus != config.StatusVerifyCompleted {
			return "", false
		}
		return config.StatusArchived, true
	case "reject_archive":
		if user.Role != config.RoleProductionMgr {
			return "", false
		}
		if currentStatus != config.StatusVerifyCompleted {
			return "", false
		}
		return config.StatusVerifyFailed, true
	case "reassign":
		return currentStatus, true
	}
	return "", false
}

func countRequiredEvidence(status config.InspectionStatus, action string) bool {
	switch action {
	case "process_verify", "reject_verify":
		return true
	}
	return false
}

func ProcessInspection(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	var req models.ProcessRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	result := doProcess(user, req)
	if result.Success {
		middleware.JSONResponse(w, http.StatusOK, result.Message, nil)
	} else {
		middleware.JSONResponse(w, http.StatusBadRequest, result.Message, nil)
	}
}

type processResult struct {
	Success bool
	Message string
	ID      string
	No      string
}

func doProcess(user models.User, req models.ProcessRequest) processResult {
	if req.InspectionID == "" {
		return processResult{false, "缺少首检记录ID", "", ""}
	}
	tx, _ := database.DB.Begin()
	var (
		status       config.InspectionStatus
		version      int
		handlerID    sql.NullString
		inspectionNo string
	)
	err := tx.QueryRow(`SELECT status, version, current_handler_id, inspection_no FROM first_inspections WHERE id = ?`,
		req.InspectionID).Scan(&status, &version, &handlerID, &inspectionNo)
	if err != nil {
		tx.Rollback()
		return processResult{false, "首检记录不存在", req.InspectionID, ""}
	}
	if req.Version > 0 && req.Version != version {
		tx.Rollback()
		return processResult{false, "版本冲突：该记录已被他人处理，请刷新后重试", req.InspectionID, inspectionNo}
	}
	if handlerID.Valid && handlerID.String != "" && handlerID.String != user.ID && req.Action != "reassign" {
		if user.Role != config.RoleProductionMgr {
			tx.Rollback()
			return processResult{false, "越权操作：该记录当前处理人不是您", req.InspectionID, inspectionNo}
		}
	}
	newStatus, allowed := validateTransition(user, status, req.Action)
	if !allowed {
		tx.Rollback()
		return processResult{false, "状态冲突或权限不足：当前状态不允许此操作", req.InspectionID, inspectionNo}
	}
	if req.ProcessOpinion == "" {
		tx.Rollback()
		return processResult{false, "处理意见必填", req.InspectionID, inspectionNo}
	}
	if countRequiredEvidence(status, req.Action) && len(req.EvidenceIDs) == 0 {
		tx.Rollback()
		return processResult{false, "缺少核验证据：请上传必要的附件凭证", req.InspectionID, inspectionNo}
	}

	var handlerName string
	var hid sql.NullString
	if req.HandlerID != "" {
		database.DB.QueryRow("SELECT real_name FROM users WHERE id = ?", req.HandlerID).Scan(&handlerName)
		hid = sql.NullString{String: req.HandlerID, Valid: true}
	}
	var deadline sql.NullTime
	if req.Deadline != "" {
		if t, err := time.Parse(time.RFC3339, req.Deadline); err == nil {
			deadline = sql.NullTime{Time: t, Valid: true}
		}
	}
	hasException := len(req.ExceptionCodes) > 0 || req.ExceptionDesc != ""

	_, err = tx.Exec(`UPDATE first_inspections SET status = ?, version = version + 1, current_handler_id = ?, current_handler = ?,
		update_at = ?, deadline = COALESCE(?, deadline), is_archived = CASE WHEN ? = 'archived' THEN 1 ELSE is_archived END,
		archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END
		WHERE id = ? AND version = ?`,
		newStatus, hid, handlerName, time.Now(), deadline, newStatus, newStatus,
		func() *time.Time { t := time.Now(); return &t }(),
		req.InspectionID, version,
	)
	if err != nil {
		tx.Rollback()
		log.Println("update err:", err)
		return processResult{false, "更新失败：" + err.Error(), req.InspectionID, inspectionNo}
	}

	_, err = tx.Exec(`INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 process_opinion, deadline, handler_id, handler_name, create_at, exception_flag, exception_desc)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), req.InspectionID, req.Action, status, newStatus,
		user.ID, user.RealName, user.Role, req.ProcessOpinion,
		deadline, hid, handlerName, time.Now(), hasException, req.ExceptionDesc,
	)
	if err != nil {
		tx.Rollback()
		return processResult{false, "写入处理记录失败", req.InspectionID, inspectionNo}
	}
	if req.AuditRemark != "" {
		_, err = tx.Exec(`INSERT INTO audit_remarks(id, inspection_id, remark, operator_id, operator_name, create_at)
			VALUES (?,?,?,?,?,?)`,
			uuid.New().String(), req.InspectionID, req.AuditRemark, user.ID, user.RealName, time.Now(),
		)
	}
	if hasException {
		codes := req.ExceptionCodes
		if len(codes) == 0 {
			codes = []string{"MANUAL"}
		}
		category := "异常"
		desc := req.ExceptionDesc
		if desc == "" {
			desc = "处理过程中发现异常，已记录"
		}
		for _, code := range codes {
			_, err = tx.Exec(`INSERT INTO exception_reasons(id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at)
				VALUES (?,?,?,?,?,?,?)`,
				uuid.New().String(), req.InspectionID, code, desc, category, user.ID, time.Now(),
			)
		}
	}
	tx.Commit()
	return processResult{true, "处理成功", req.InspectionID, inspectionNo}
}

func BatchProcess(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	var req models.BatchProcessRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	if len(req.Items) == 0 {
		middleware.JSONResponse(w, http.StatusBadRequest, "未选择任何记录", nil)
		return
	}
	result := models.BatchProcessResult{Items: make([]models.BatchProcessResultItem, 0, len(req.Items))}
	for _, item := range req.Items {
		if item.Action == "" {
			item.Action = req.Action
		}
		if item.ProcessOpinion == "" {
			item.ProcessOpinion = req.CommonOp
		}
		pr := doProcess(user, item)
		it := models.BatchProcessResultItem{
			InspectionID: pr.ID,
			InspectionNo: pr.No,
			Success:      pr.Success,
			Message:      pr.Message,
		}
		if it.InspectionID == "" {
			it.InspectionID = item.InspectionID
		}
		result.Items = append(result.Items, it)
		if pr.Success {
			result.SuccessCount++
		} else {
			result.FailCount++
		}
	}
	middleware.JSONResponse(w, http.StatusOK, "批量处理完成", result)
}

func GetStatistics(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	type stat struct {
		Total       int64 `json:"total"`
		Pending     int64 `json:"pending_verify"`
		Failed      int64 `json:"verify_failed"`
		Completed   int64 `json:"verify_completed"`
		Archived    int64 `json:"archived"`
		Overdue     int64 `json:"overdue"`
		Approaching int64 `json:"approaching"`
		MyPending   int64 `json:"my_pending"`
	}
	var s stat
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections").Scan(&s.Total)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='pending_verify'").Scan(&s.Pending)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='verify_failed'").Scan(&s.Failed)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='verify_completed'").Scan(&s.Completed)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='archived'").Scan(&s.Archived)
	now := time.Now()
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE deadline < ? AND status != 'archived'", now).Scan(&s.Overdue)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE deadline >= ? AND deadline < ? AND status != 'archived'",
		now, now.Add(24*time.Hour)).Scan(&s.Approaching)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE current_handler_id = ? AND status != 'archived'", user.ID).Scan(&s.MyPending)
	middleware.JSONResponse(w, http.StatusOK, "success", s)
}

func UploadAttachment(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	inspID := r.FormValue("inspection_id")
	fileName := r.FormValue("file_name")
	evidenceType := r.FormValue("evidence_type")
	if inspID == "" || fileName == "" {
		middleware.JSONResponse(w, http.StatusBadRequest, "参数不全", nil)
		return
	}
	id := uuid.New().String()
	url := "/uploads/" + id + "-" + fileName
	_, err := database.DB.Exec(`INSERT INTO attachments(id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, evidence_type)
		VALUES (?,?,?,?,?,?,?,?)`,
		id, inspID, fileName, r.FormValue("file_type"), 0, url, user.ID, evidenceType,
	)
	if err != nil {
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	middleware.JSONResponse(w, http.StatusOK, "上传成功", models.Attachment{
		ID: id, FileName: fileName, FileURL: url, EvidenceType: evidenceType, UploadedBy: user.ID, UploadedAt: time.Now(),
	})
}
