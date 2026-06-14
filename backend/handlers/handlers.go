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

func getUserByID(id string) (string, error) {
	var name string
	err := database.DB.QueryRow("SELECT real_name FROM users WHERE id = ?", id).Scan(&name)
	return name, err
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

	var handlerID, handlerName string
	if insp.CurrentHandlerID != "" {
		name, err := getUserByID(insp.CurrentHandlerID)
		if err == nil {
			handlerID = insp.CurrentHandlerID
			handlerName = name
		}
	} else {
		row := database.DB.QueryRow("SELECT id, real_name FROM users WHERE role = ? ORDER BY create_at LIMIT 1", config.RoleQualityEngineer)
		var uid, uname string
		if err := row.Scan(&uid, &uname); err == nil {
			handlerID = uid
			handlerName = uname
		}
	}

	tx, _ := database.DB.Begin()
	_, err := tx.Exec(`
		INSERT INTO first_inspections
		(id, inspection_no, material_code, material_name, spec, batch_no, quantity, production_line, work_order_no,
		 status, current_handler_id, current_handler, initiator_id, initiator_name, initiate_time, deadline, version)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		id, no, insp.MaterialCode, insp.MaterialName, insp.Spec, insp.BatchNo,
		insp.Quantity, insp.ProductionLine, insp.WorkOrderNo, config.StatusPendingVerify,
		handlerID, handlerName, user.ID, user.RealName, time.Now(), deadline, 1,
	)
	if err != nil {
		tx.Rollback()
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}

	var hID sql.NullString
	var hName sql.NullString
	if handlerID != "" {
		hID = sql.NullString{String: handlerID, Valid: true}
		hName = sql.NullString{String: handlerName, Valid: true}
	}
	dl := sql.NullTime{Time: deadline, Valid: true}
	_, err = tx.Exec(`
		INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role, process_opinion, deadline, handler_id, handler_name, create_at)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), id, "initiate", "", config.StatusPendingVerify,
		user.ID, user.RealName, user.Role, "物料员发起首检登记",
		dl, hID, hName, time.Now(),
	)
	if err != nil {
		tx.Rollback()
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}

	for _, att := range insp.Attachments {
		if att.FileName == "" {
			continue
		}
		aid := uuid.New().String()
		url := att.FileURL
		if url == "" {
			url = "/uploads/" + aid + "-" + att.FileName
		}
		evType := att.EvidenceType
		if evType == "" {
			evType = "evidence_other"
		}
		_, err = tx.Exec(`
			INSERT INTO attachments(id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, evidence_type)
			VALUES (?,?,?,?,?,?,?,?)`,
			aid, id, att.FileName, att.FileType, att.FileSize, url, user.ID, evType,
		)
	}

	if insp.DefectDescription != "" || insp.InspectionResult != "" {
		_, err = tx.Exec(
			`UPDATE first_inspections SET inspection_result = ?, defect_description = ? WHERE id = ?`,
			insp.InspectionResult, insp.DefectDescription, id,
		)
	}

	tx.Commit()
	middleware.JSONResponse(w, http.StatusCreated, "登记成功", map[string]interface{}{
		"id":                 id,
		"inspection_no":      no,
		"current_handler_id": handlerID,
		"current_handler":    handlerName,
		"deadline":           deadline,
		"version":            1,
	})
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
	scope := query.Get("scope")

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
		sql += " AND (inspection_no LIKE ? OR material_name LIKE ? OR batch_no LIKE ? OR material_code LIKE ?)"
		k := "%" + keyword + "%"
		args = append(args, k, k, k, k)
	}
	if initiatorID != "" {
		sql += " AND initiator_id = ?"
		args = append(args, initiatorID)
	}
	if handlerID != "" {
		sql += " AND current_handler_id = ?"
		args = append(args, handlerID)
	}
	if scope == "my" {
		switch user.Role {
		case config.RoleMaterialStaff:
			sql += " AND initiator_id = ?"
			args = append(args, user.ID)
		case config.RoleQualityEngineer, config.RoleProductionMgr:
			sql += " AND current_handler_id = ?"
			args = append(args, user.ID)
		}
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

type rowScanner interface {
	Scan(dest ...interface{}) error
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

func needEvidence(action string) bool {
	switch action {
	case "process_verify", "reject_verify", "confirm_archive", "reject_archive":
		return true
	}
	return false
}

func actionLabel(a string) string {
	switch a {
	case "initiate":
		return "发起登记"
	case "submit_verify":
		return "提交核验"
	case "process_verify":
		return "核验通过"
	case "reject_verify":
		return "核验驳回"
	case "confirm_archive":
		return "确认归档"
	case "reject_archive":
		return "退回补正"
	case "reassign":
		return "转派处理"
	}
	return a
}

type processResult struct {
	Success        bool
	Message        string
	ID             string
	No             string
	ErrorCode      string
	ErrorCategory  string
	Status         config.InspectionStatus
	CurrentHandler string
	Version        int
}

func ProcessInspection(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	var req models.ProcessRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	result := doProcess(user, req)
	code := http.StatusOK
	if !result.Success {
		code = http.StatusBadRequest
	}
	middleware.JSONResponse(w, code, result.Message, map[string]interface{}{
		"id":            result.ID,
		"inspection_no": result.No,
		"success":       result.Success,
	})
}

func doProcess(user models.User, req models.ProcessRequest) processResult {
	baseResult := processResult{
		ID: req.InspectionID,
	}
	if req.InspectionID == "" {
		baseResult.Success = false
		baseResult.Message = "缺少首检记录ID"
		return baseResult
	}

	db := database.DB
	var (
		status       config.InspectionStatus
		version      int
		handlerID    sql.NullString
		handlerName  sql.NullString
		inspectionNo string
		deadlineDB   time.Time
	)
	err := db.QueryRow(`SELECT status, version, current_handler_id, current_handler, inspection_no, deadline FROM first_inspections WHERE id = ?`,
		req.InspectionID).Scan(&status, &version, &handlerID, &handlerName, &inspectionNo, &deadlineDB)
	if err != nil {
		baseResult.Success = false
		baseResult.Message = "首检记录不存在"
		baseResult.No = inspectionNo
		return baseResult
	}

	baseResult.No = inspectionNo
	baseResult.Status = status
	baseResult.Version = version
	if handlerName.Valid {
		baseResult.CurrentHandler = handlerName.String
	} else if handlerID.Valid {
		baseResult.CurrentHandler = handlerID.String
	}

	isOverdue := time.Now().After(deadlineDB)

	// 版本校验
	if req.Version > 0 && req.Version != version {
		writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status, "版本冲突：该记录已被他人处理，请刷新后重试", "VER_CONFLICT", "版本冲突/旧版本", req.AuditRemark)
		baseResult.Success = false
		baseResult.Message = "版本冲突：该记录已被他人处理，请刷新后重试"
		baseResult.ErrorCode = "VER_CONFLICT"
		baseResult.ErrorCategory = "版本冲突/旧版本"
		return baseResult
	}

	// 越权校验：非处理人不能操作（生产经理可越级）
	if handlerID.Valid && handlerID.String != "" && handlerID.String != user.ID && req.Action != "reassign" {
		if user.Role != config.RoleProductionMgr {
			writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status, "越权操作：该记录当前处理人不是您", "AUTH_DENIED", "越权/非处理人", req.AuditRemark)
			baseResult.Success = false
			baseResult.Message = "越权操作：该记录当前处理人不是您"
			baseResult.ErrorCode = "AUTH_DENIED"
			baseResult.ErrorCategory = "越权/非处理人"
			return baseResult
		}
	}

	// 角色+状态 校验
	newStatus, allowed := validateTransition(user, status, req.Action)
	if !allowed {
		writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status, "状态冲突或权限不足：当前状态不允许此操作", "STATE_CONFLICT", "状态冲突/角色不符", req.AuditRemark)
		baseResult.Success = false
		baseResult.Message = "状态冲突或权限不足：当前状态不允许此操作"
		baseResult.ErrorCode = "STATE_CONFLICT"
		baseResult.ErrorCategory = "状态冲突/角色不符"
		return baseResult
	}

	// 处理意见必填
	if req.ProcessOpinion == "" {
		writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status, "处理意见必填", "MISSING_OPINION", "缺少必填字段", req.AuditRemark)
		baseResult.Success = false
		baseResult.Message = "处理意见必填"
		baseResult.ErrorCode = "MISSING_OPINION"
		baseResult.ErrorCategory = "缺少必填字段"
		return baseResult
	}

	// 证据校验
	if needEvidence(req.Action) && len(req.EvidenceIDs) == 0 {
		writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status, "缺少核验证据：请上传必要的附件凭证", "MISSING_EVIDENCE", "缺证据/缺材料", req.AuditRemark)
		baseResult.Success = false
		baseResult.Message = "缺少核验证据：请上传必要的附件凭证"
		baseResult.ErrorCode = "MISSING_EVIDENCE"
		baseResult.ErrorCategory = "缺证据/缺材料"
		return baseResult
	}

	// 逾期处理拦截：已逾期且为批量推进类动作，单独提示但允许生产经理特批
	if isOverdue && req.Action != "submit_verify" && req.Action != "reject_verify" && req.Action != "reject_archive" {
		// 逾期单不能走 核验通过/确认归档 等「放行」动作，需先补正
		if req.Action == "process_verify" || req.Action == "confirm_archive" {
			// 品质工程师逾期放行 或 生产经理逾期归档 都拦截，需先申请补正
			writeFailRecord(req.InspectionID, inspectionNo, user, req.Action, status,
				"已逾期单据不可直接放行，请退回补正或标注异常原因后逐条特批",
				"OVERDUE_BLOCK", "超时/逾期", req.AuditRemark)
			baseResult.Success = false
			baseResult.Message = "已逾期单据不可直接放行，请退回补正或标注异常原因后逐条特批"
			baseResult.ErrorCode = "OVERDUE_BLOCK"
			baseResult.ErrorCategory = "超时/逾期"
			return baseResult
		}
	}

	// === 以上校验通过，执行正式流转 ===
	tx, _ := database.DB.Begin()

	var nextHandlerID, nextHandlerName string
	if req.HandlerID != "" {
		if name, err := getUserByID(req.HandlerID); err == nil {
			nextHandlerID = req.HandlerID
			nextHandlerName = name
		}
	} else {
		nextHandlerID, nextHandlerName = autoNextHandler(req.Action, status, req.InspectionID)
	}

	var nextHID sql.NullString
	var nextHName sql.NullString
	if nextHandlerID != "" {
		nextHID = sql.NullString{String: nextHandlerID, Valid: true}
		nextHName = sql.NullString{String: nextHandlerName, Valid: true}
	}

	var newDeadline sql.NullTime
	if req.Deadline != "" {
		if t, err := time.Parse(time.RFC3339, req.Deadline); err == nil {
			newDeadline = sql.NullTime{Time: t, Valid: true}
		}
	}

	hasException := len(req.ExceptionCodes) > 0 || req.ExceptionDesc != ""
	isReject := req.Action == "reject_verify" || req.Action == "reject_archive"
	if isReject {
		hasException = true
	}

	now := time.Now()
	isArchived := newStatus == config.StatusArchived

	_, err = tx.Exec(`UPDATE first_inspections SET
		status = ?,
		version = version + 1,
		current_handler_id = ?,
		current_handler = ?,
		update_at = ?,
		deadline = COALESCE(?, deadline),
		is_archived = CASE WHEN ? = 1 THEN 1 ELSE is_archived END,
		archived_at = CASE WHEN ? = 1 THEN ? ELSE archived_at END,
		inspection_result = CASE WHEN ? = 'process_verify' AND inspection_result IS NULL THEN '合格' ELSE inspection_result END
		WHERE id = ? AND version = ?`,
		newStatus,
		nextHID, nextHName,
		now,
		newDeadline,
		isArchived, isArchived, now,
		req.Action,
		req.InspectionID, version,
	)
	if err != nil {
		tx.Rollback()
		log.Println("update err:", err)
		baseResult.Success = false
		baseResult.Message = "更新失败：" + err.Error()
		return baseResult
	}

	_, err = tx.Exec(`INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 process_opinion, deadline, handler_id, handler_name, create_at, exception_flag, exception_desc)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), req.InspectionID, req.Action, status, newStatus,
		user.ID, user.RealName, user.Role, req.ProcessOpinion,
		newDeadline, nextHID, nextHName, now, hasException, req.ExceptionDesc,
	)
	if err != nil {
		tx.Rollback()
		baseResult.Success = false
		baseResult.Message = "写入处理记录失败"
		return baseResult
	}

	if req.AuditRemark != "" {
		_, err = tx.Exec(`INSERT INTO audit_remarks(id, inspection_id, remark, operator_id, operator_name, create_at)
			VALUES (?,?,?,?,?,?)`,
			uuid.New().String(), req.InspectionID, req.AuditRemark, user.ID, user.RealName, now,
		)
	}

	if hasException {
		var code string
		var desc string
		category := "异常"
		if isReject {
			code = "REJECT_" + string(user.Role)
			category = "退回补正"
			desc = req.ProcessOpinion
			if req.ExceptionDesc != "" {
				desc = req.ExceptionDesc
			}
		} else {
			if len(req.ExceptionCodes) > 0 {
				code = req.ExceptionCodes[0]
			} else {
				code = "MANUAL"
			}
			desc = req.ExceptionDesc
			if desc == "" {
				desc = "处理过程中发现异常，已记录"
			}
		}
		_, err = tx.Exec(`INSERT INTO exception_reasons(id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at)
			VALUES (?,?,?,?,?,?,?)`,
			uuid.New().String(), req.InspectionID, code, desc, category, user.ID, now,
		)
	}

	if isReject {
		// 退回补正动作，追加一条更明确的异常记录
		_, err = tx.Exec(`INSERT INTO exception_reasons(id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at)
			VALUES (?,?,?,?,?,?,?)`,
			uuid.New().String(), req.InspectionID, "RECTIFY_REQUIRED",
			req.Action+" 退回，需补正："+req.ProcessOpinion,
			"补正/整改", user.ID, now,
		)
	}

	tx.Commit()
	baseResult.Success = true
	baseResult.Message = "处理成功"
	baseResult.Status = newStatus
	baseResult.Version = version + 1
	baseResult.CurrentHandler = nextHandlerName
	return baseResult
}

func writeFailRecord(inspID, inspNo string, user models.User, action string, fromStatus config.InspectionStatus, msg, code, category, auditRemark string) {
	now := time.Now()
	database.DB.Exec(`INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 process_opinion, create_at, exception_flag, exception_desc)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), inspID, action+"_fail", fromStatus, fromStatus,
		user.ID, user.RealName, user.Role, "【失败尝试】"+msg,
		now, true, msg,
	)
	database.DB.Exec(`INSERT INTO exception_reasons(id, inspection_id, reason_code, reason_desc, category, reported_by, reported_at)
		VALUES (?,?,?,?,?,?,?)`,
		uuid.New().String(), inspID, code, msg, category, user.ID, now,
	)
	if auditRemark != "" {
		database.DB.Exec(`INSERT INTO audit_remarks(id, inspection_id, remark, operator_id, operator_name, create_at)
			VALUES (?,?,?,?,?,?)`,
			uuid.New().String(), inspID, "【批量审计】"+auditRemark, user.ID, user.RealName, now,
		)
	}
}

func autoNextHandler(action string, fromStatus config.InspectionStatus, inspID string) (string, string) {
	var targetRole config.Role
	switch action {
	case "initiate", "submit_verify":
		targetRole = config.RoleQualityEngineer
	case "process_verify":
		targetRole = config.RoleProductionMgr
	case "reject_verify", "reject_archive":
		// 退回给发起人
		var initiatorID, initiatorName string
		row := database.DB.QueryRow("SELECT initiator_id, initiator_name FROM first_inspections WHERE id = ?", inspID)
		if err := row.Scan(&initiatorID, &initiatorName); err == nil {
			return initiatorID, initiatorName
		}
		return "", ""
	case "confirm_archive":
		return "", ""
	default:
		return "", ""
	}
	var uid, uname string
	row := database.DB.QueryRow("SELECT id, real_name FROM users WHERE role = ? ORDER BY create_at LIMIT 1", targetRole)
	if err := row.Scan(&uid, &uname); err != nil {
		return "", ""
	}
	return uid, uname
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
	for i := range req.Items {
		item := &req.Items[i]
		if item.Action == "" {
			item.Action = req.Action
		}
		if item.ProcessOpinion == "" {
			item.ProcessOpinion = req.CommonOp
		}
		if item.AuditRemark == "" {
			item.AuditRemark = req.CommonAuditRemark
		}
		pr := doProcess(user, *item)
		result.Items = append(result.Items, models.BatchProcessResultItem{
			InspectionID:   pr.ID,
			InspectionNo:   pr.No,
			Success:        pr.Success,
			Message:        pr.Message,
			ErrorCode:      pr.ErrorCode,
			ErrorCategory:  pr.ErrorCategory,
			Status:         pr.Status,
			CurrentHandler: pr.CurrentHandler,
			Version:        pr.Version,
		})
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
		MyInitiated int64 `json:"my_initiated"`
	}
	var s stat
	now := time.Now()
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections").Scan(&s.Total)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='pending_verify'").Scan(&s.Pending)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='verify_failed'").Scan(&s.Failed)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='verify_completed'").Scan(&s.Completed)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE status='archived'").Scan(&s.Archived)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE deadline < ? AND status != 'archived'", now).Scan(&s.Overdue)
	database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE deadline >= ? AND deadline < ? AND status != 'archived'",
		now, now.Add(24*time.Hour)).Scan(&s.Approaching)

	switch user.Role {
	case config.RoleMaterialStaff:
		database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE initiator_id = ? AND status != 'archived'", user.ID).Scan(&s.MyInitiated)
		database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE initiator_id = ? AND status = 'verify_failed'", user.ID).Scan(&s.MyPending)
	case config.RoleQualityEngineer, config.RoleProductionMgr:
		database.DB.QueryRow("SELECT COUNT(*) FROM first_inspections WHERE current_handler_id = ? AND status != 'archived'", user.ID).Scan(&s.MyPending)
	}

	middleware.JSONResponse(w, http.StatusOK, "success", s)
}

type UploadAttachmentRequest struct {
	InspectionID string `json:"inspection_id"`
	FileName     string `json:"file_name"`
	FileType     string `json:"file_type"`
	EvidenceType string `json:"evidence_type"`
}

func UploadAttachment(w http.ResponseWriter, r *http.Request) {
	user, _ := middleware.GetCurrentUser(r)
	var req UploadAttachmentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.JSONResponse(w, http.StatusBadRequest, "请求格式错误", nil)
		return
	}
	if req.InspectionID == "" || req.FileName == "" {
		middleware.JSONResponse(w, http.StatusBadRequest, "参数不全", nil)
		return
	}
	id := uuid.New().String()
	url := "/uploads/" + id + "-" + req.FileName
	evidenceType := req.EvidenceType
	if evidenceType == "" {
		evidenceType = "evidence_other"
	}
	_, err := database.DB.Exec(`INSERT INTO attachments(id, inspection_id, file_name, file_type, file_size, file_url, uploaded_by, evidence_type)
		VALUES (?,?,?,?,?,?,?,?)`,
		id, req.InspectionID, req.FileName, req.FileType, 0, url, user.ID, evidenceType,
	)
	if err != nil {
		middleware.JSONResponse(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}

	database.DB.Exec(`INSERT INTO process_records
		(id, inspection_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 process_opinion, create_at)
		VALUES (?,?,?,?,?,?,?,?,?,?)`,
		uuid.New().String(), req.InspectionID, "add_evidence",
		"", "",
		user.ID, user.RealName, user.Role,
		"登记凭证："+req.FileName+"（"+evidenceType+"）",
		time.Now(),
	)

	middleware.JSONResponse(w, http.StatusOK, "上传成功", models.Attachment{
		ID: id, FileName: req.FileName, FileURL: url, EvidenceType: evidenceType,
		UploadedBy: user.ID, UploadedAt: time.Now(),
	})
}
