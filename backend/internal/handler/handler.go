package handler

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"

	"library-trace/internal/auth"
	"library-trace/internal/db"
	"library-trace/internal/middleware"
	"library-trace/internal/model"
)

const RECORD_SELECT = `SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
	return_date, overdue_days, overdue_fee, overdue_fee_paid_proof, status,
	registrar_id, registrar_name, reviewer_id, reviewer_name,
	archivist_id, archivist_name, remark, info_incomplete, info_missing_fields,
	latest_evidence, latest_exception_reason,
	created_at, updated_at, historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records`

func Login(c echo.Context) error {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	var u model.User
	err := db.DB.QueryRow(`SELECT id, username, password, role, name FROM users WHERE username = ?`, req.Username).
		Scan(&u.ID, &u.Username, &u.Password, &u.Role, &u.Name)
	if err == sql.ErrNoRows || u.Password != req.Password {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}
	token, err := auth.GenerateToken(u)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "生成令牌失败"})
	}
	return c.JSON(http.StatusOK, map[string]interface{}{
		"token": token,
		"user":  map[string]interface{}{"id": u.ID, "username": u.Username, "role": u.Role, "name": u.Name},
	})
}

func Me(c echo.Context) error {
	claims := middleware.GetClaims(c)
	return c.JSON(http.StatusOK, map[string]interface{}{
		"id": claims.UserID, "username": claims.Username, "role": claims.Role, "name": claims.Name,
	})
}

func checkDuplicate(readerCardNo, bookISBN, borrowDate, excludeID string) (bool, string, *model.BorrowRecord) {
	rows, _ := db.DB.Query(RECORD_SELECT+` WHERE reader_card_no = ? AND book_isbn = ? AND borrow_date = ?`,
		readerCardNo, bookISBN, borrowDate)
	defer rows.Close()
	for rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err == nil && r.ID != excludeID && !r.IsDuplicateBlocked {
			reason := "检测到重复补录/覆盖写入：读者证号" + readerCardNo + " + ISBN" + bookISBN + " + 借阅日期" + borrowDate +
				" 已存在（借阅记录ID: " + r.ID + "），按历史追溯规则拦截，防止覆盖写入。借阅记录停在原队列 pending_registration。"
			return true, reason, &r
		}
	}
	return false, "", nil
}

func ListBorrowRecords(c echo.Context) error {
	claims := middleware.GetClaims(c)
	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	query := RECORD_SELECT + " WHERE 1=1"
	args := []interface{}{}
	if status != "" && status != "all" {
		query += " AND status = ?"
		args = append(args, status)
	}
	if keyword != "" {
		query += " AND (reader_card_no LIKE ? OR reader_name LIKE ? OR book_isbn LIKE ? OR book_title LIKE ? OR id LIKE ? OR remark LIKE ?)"
		kw := "%" + keyword + "%"
		for i := 0; i < 6; i++ {
			args = append(args, kw)
		}
	}
	query += " ORDER BY created_at DESC LIMIT 500"
	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	list := []model.BorrowRecord{}
	for rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err == nil {
			list = append(list, r)
		}
	}
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_records": list,
		"current_role":   claims.Role,
	})
}

func GetBorrowRecord(c echo.Context) error {
	id := c.Param("id")
	rows, err := db.DB.Query(RECORD_SELECT+` WHERE id = ?`, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	if rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err != nil {
			return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return c.JSON(http.StatusOK, map[string]interface{}{"borrow_record": r})
	}
	return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
}

func parseOverdue(v interface{}) *int {
	switch x := v.(type) {
	case float64:
		d := int(x)
		return &d
	case int:
		return &x
	}
	return nil
}
func parseFee(v interface{}) *float64 {
	switch x := v.(type) {
	case float64:
		return &x
	}
	return nil
}

func CreateBorrowRecord(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var raw struct {
		ReaderCardNo        string      `json:"reader_card_no"`
		ReaderName          string      `json:"reader_name"`
		BookISBN            string      `json:"book_isbn"`
		BookTitle           string      `json:"book_title"`
		BorrowDate          string      `json:"borrow_date"`
		DueDate             string      `json:"due_date"`
		ReturnDate          interface{} `json:"return_date"`
		OverdueDays         interface{} `json:"overdue_days"`
		OverdueFee          interface{} `json:"overdue_fee"`
		OverdueFeePaidProof string      `json:"overdue_fee_paid_proof"`
		Remark              string      `json:"remark"`
		Evidence            string      `json:"evidence"`
		ExceptionReason     string      `json:"exception_reason"`
	}
	if err := c.Bind(&raw); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r := &model.BorrowRecord{
		ReaderCardNo:        raw.ReaderCardNo,
		ReaderName:          raw.ReaderName,
		BookISBN:            raw.BookISBN,
		BookTitle:           raw.BookTitle,
		BorrowDate:          raw.BorrowDate,
		DueDate:             raw.DueDate,
		OverdueFeePaidProof: raw.OverdueFeePaidProof,
		Remark:              raw.Remark,
	}
	if s, ok := raw.ReturnDate.(string); ok && s != "" {
		r.ReturnDate = &s
	}
	r.OverdueDays = parseOverdue(raw.OverdueDays)
	r.OverdueFee = parseFee(raw.OverdueFee)

	dup, reason, _ := checkDuplicate(r.ReaderCardNo, r.BookISBN, r.BorrowDate, "")
	now := time.Now()
	id := "br" + uuid.New().String()[:8]

	status := model.StatusPendingRegistration
	isBlocked := false
	blockReason := ""
	historicalID := ""
	if dup {
		isBlocked = true
		blockReason = reason
		q := `SELECT id FROM borrow_records WHERE reader_card_no = ? AND book_isbn = ? AND borrow_date = ? AND is_duplicate_blocked = 0 LIMIT 1`
		db.DB.QueryRow(q, r.ReaderCardNo, r.BookISBN, r.BorrowDate).Scan(&historicalID)
	} else {
		missing := db.DetectMissingFields(r)
		if len(missing) == 0 {
			status = model.StatusRegistered
		} else {
			status = model.StatusPendingRegistration
		}
	}
	missingFields, _ := json.Marshal(r.InfoMissingFields)
	registrarID := claims.UserID
	registrarName := claims.Name

	latestEvidence := raw.Evidence
	latestException := raw.ExceptionReason
	if isBlocked {
		if latestEvidence == "" {
			latestEvidence = "查重报告_" + id + ".txt"
		}
		latestException = "重复补录/覆盖写入拦截"
	} else if len(r.InfoMissingFields) > 0 {
		if latestException == "" {
			latestException = "借阅登记/逾期处理信息不齐：" + strings.Join(r.InfoMissingFields, ",")
		}
	}

	_, err := db.DB.Exec(`INSERT INTO borrow_records (
		id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date, return_date,
		overdue_days, overdue_fee, overdue_fee_paid_proof, status,
		registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields,
		latest_evidence, latest_exception_reason, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, r.ReaderCardNo, r.ReaderName, r.BookISBN, r.BookTitle, r.BorrowDate, r.DueDate,
		r.ReturnDate, r.OverdueDays, r.OverdueFee, r.OverdueFeePaidProof, status,
		registrarID, registrarName, r.Remark,
		boolToInt(len(r.InfoMissingFields) > 0), string(missingFields),
		latestEvidence, latestException,
		now, now, ifEmpty(historicalID),
		boolToInt(isBlocked), blockReason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	atID := "at" + uuid.New().String()[:8]
	action := model.ActionRegister
	fromStatus := model.StatusPendingRegistration
	toStatus := status
	evidence := latestEvidence
	exceptionReason := latestException
	remark := r.Remark
	if isBlocked {
		action = model.ActionReject
		toStatus = model.StatusPendingRegistration
		remark = blockReason
	} else {
		if len(r.InfoMissingFields) > 0 {
			if remark == "" {
				remark = "借阅登记、逾期处理信息不齐，借阅记录停在原队列 pending_registration，等待补正"
			}
		} else {
			if remark == "" {
				remark = "借阅记录登记完成，借阅登记与逾期处理信息齐全，可进入下一流程"
			}
		}
	}
	_, err = db.DB.Exec(`INSERT INTO borrow_audit_trails (
		id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp, missing_fields_snapshot
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		atID, id, action, claims.UserID, claims.Name, claims.Role,
		fromStatus, toStatus, evidence, exceptionReason, remark, now, string(missingFields))
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	result := map[string]interface{}{
		"borrow_record_id":        id,
		"status":                  toStatus,
		"info_incomplete":         len(r.InfoMissingFields) > 0,
		"info_missing_fields":     r.InfoMissingFields,
		"latest_evidence":         latestEvidence,
		"latest_exception_reason": latestException,
	}
	if isBlocked {
		result["intercepted"] = true
		result["intercept_reason"] = blockReason
		result["historical_borrow_record_id"] = historicalID
	} else {
		result["intercepted"] = false
	}
	return c.JSON(http.StatusCreated, result)
}

func ifEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func writeAudit(tx *sql.Tx, borrowID string, action model.ActionType, claims *auth.Claims,
	from, to model.BorrowRecordStatus, evidence, exReason, remark string,
	missingFields []string) (string, error) {
	atID := "at" + uuid.New().String()[:8]
	missJSON, _ := json.Marshal(missingFields)
	_, err := tx.Exec(`INSERT INTO borrow_audit_trails (
		id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp, missing_fields_snapshot
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		atID, borrowID, action, claims.UserID, claims.Name, claims.Role,
		from, to, evidence, exReason, remark, time.Now(), string(missJSON))
	return atID, err
}

func getRecordByID(id string) (*model.BorrowRecord, error) {
	rows, err := db.DB.Query(RECORD_SELECT+` WHERE id = ?`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err != nil {
			return nil, err
		}
		return &r, nil
	}
	return nil, sql.ErrNoRows
}

func RequestCorrect(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r, err := getRecordByID(req.BorrowRecordID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
	}
	if r.Status != model.StatusRegistered && r.Status != model.StatusPendingCorrection && r.Status != model.StatusPendingRegistration {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许发起补正"})
	}
	db.RecalcAndWriteback(r)
	if len(req.MissingFields) == 0 {
		req.MissingFields = db.DetectMissingFields(r)
	}
	if len(req.MissingFields) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "借阅登记与逾期处理信息齐全，无需发起补正"})
	}
	tx, _ := db.DB.Begin()
	fromStatus := r.Status
	toStatus := model.StatusPendingCorrection
	missingJSON, _ := json.Marshal(req.MissingFields)
	remark := req.Remark
	if remark == "" {
		remark = "借阅登记、逾期处理信息不齐，借阅记录停在原队列 pending_correction，等待补正，不进入核验/归档流程"
	}
	exReason := req.ExceptionReason
	if exReason == "" {
		exReason = "借阅登记/逾期处理信息不齐：" + strings.Join(req.MissingFields, ",")
	}
	evidence := req.Evidence
	if evidence == "" {
		evidence = "发起补正申请单_" + r.ID + ".pdf"
	}
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, info_incomplete = 1, info_missing_fields = ?,
		remark = ?, latest_evidence = ?, latest_exception_reason = ?, updated_at = ? WHERE id = ?`,
		toStatus, string(missingJSON), remark, evidence, exReason, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionRequestCorrect, claims, fromStatus, toStatus, evidence, exReason, remark, req.MissingFields)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id":        r.ID,
		"status":                  toStatus,
		"info_incomplete":         true,
		"info_missing_fields":     req.MissingFields,
		"latest_evidence":         evidence,
		"latest_exception_reason": exReason,
		"stay_in_queue":           true,
	})
}

func Correct(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r, err := getRecordByID(req.BorrowRecordID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
	}
	if r.Status != model.StatusPendingCorrection && r.Status != model.StatusPendingRegistration {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许补正"})
	}
	db.RecalcAndWriteback(r)
	ud := req.UpdateData
	if v, ok := ud["reader_card_no"].(string); ok && v != "" {
		r.ReaderCardNo = v
	}
	if v, ok := ud["reader_name"].(string); ok && v != "" {
		r.ReaderName = v
	}
	if v, ok := ud["book_isbn"].(string); ok && v != "" {
		r.BookISBN = v
	}
	if v, ok := ud["book_title"].(string); ok && v != "" {
		r.BookTitle = v
	}
	if v, ok := ud["borrow_date"].(string); ok && v != "" {
		r.BorrowDate = v
	}
	if v, ok := ud["due_date"].(string); ok && v != "" {
		r.DueDate = v
	}
	if v, ok := ud["return_date"].(string); ok && v != "" {
		r.ReturnDate = &v
	}
	if v, ok := ud["overdue_days"]; ok {
		r.OverdueDays = parseOverdue(v)
	}
	if v, ok := ud["overdue_fee"]; ok {
		r.OverdueFee = parseFee(v)
	}
	if v, ok := ud["overdue_fee_paid_proof"].(string); ok {
		r.OverdueFeePaidProof = v
	}
	if v, ok := ud["remark"].(string); ok {
		r.Remark = v
	}
	fromStatus := r.Status
	missing := db.DetectMissingFields(r)
	toStatus := model.StatusRegistered
	if len(missing) > 0 {
		toStatus = model.StatusPendingCorrection
	}
	tx, _ := db.DB.Begin()
	missingJSON, _ := json.Marshal(missing)
	remark := req.Remark
	if remark == "" {
		if len(missing) == 0 {
			remark = "补正完成：借阅登记与逾期处理信息齐全，借阅记录恢复正常流转"
		} else {
			remark = "部分补正：仍有缺失（" + strings.Join(missing, ",") + "），借阅记录继续停在原队列 pending_correction"
		}
	}
	exReason := req.ExceptionReason
	if exReason == "" && len(missing) > 0 {
		exReason = "仍缺：" + strings.Join(missing, ",")
	}
	evidence := req.Evidence
	if evidence == "" {
		evidence = "补正材料_" + r.ID + ".zip"
	}
	_, err = tx.Exec(`UPDATE borrow_records SET
		reader_card_no = ?, reader_name = ?, book_isbn = ?, book_title = ?, borrow_date = ?, due_date = ?,
		return_date = ?, overdue_days = ?, overdue_fee = ?, overdue_fee_paid_proof = ?,
		status = ?, info_incomplete = ?, info_missing_fields = ?,
		remark = ?, latest_evidence = ?, latest_exception_reason = ?, updated_at = ? WHERE id = ?`,
		r.ReaderCardNo, r.ReaderName, r.BookISBN, r.BookTitle, r.BorrowDate, r.DueDate,
		r.ReturnDate, r.OverdueDays, r.OverdueFee, r.OverdueFeePaidProof,
		toStatus, boolToInt(len(missing) > 0), string(missingJSON),
		remark, evidence, exReason, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionCorrect, claims, fromStatus, toStatus, evidence, exReason, remark, missing)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id":        r.ID,
		"status":                  toStatus,
		"info_missing_fields":     missing,
		"info_incomplete":         len(missing) > 0,
		"latest_evidence":         evidence,
		"latest_exception_reason": exReason,
		"stay_in_queue":           len(missing) > 0,
	})
}

func Process(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r, err := getRecordByID(req.BorrowRecordID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
	}
	missing := db.RecalcAndWriteback(r)
	if r.InfoIncomplete {
		evidence, exReason, _ := db.WriteIncompleteBlockTrace(r, missing,
			claims.UserID, claims.Name, claims.Role, model.ActionProcess,
			req.Evidence, req.ExceptionReason, "")
		actionLabel := "办理核验"
		return c.JSON(http.StatusOK, map[string]interface{}{
			"borrow_record_id":        r.ID,
			"status":                  r.Status,
			"error":                   "借阅登记、逾期处理信息不齐，借阅记录停在原队列，不能" + actionLabel,
			"info_missing_fields":     missing,
			"latest_evidence":         evidence,
			"latest_exception_reason": exReason,
			"stay_in_queue":           true,
			"blocked":                 true,
			"block_action":            model.ActionProcess,
			"block_action_label":      actionLabel,
			"info_incomplete":         true,
			"remark":                  r.Remark,
			"updated_at":              time.Now(),
		})
	}
	if r.Status != model.StatusRegistered && r.Status != model.StatusUnderReview {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许办理核验"})
	}
	fromStatus := r.Status
	toStatus := model.StatusReviewed
	remark := req.Remark
	if req.ExceptionReason != "" {
		toStatus = model.StatusPendingRecheck
		if remark == "" {
			remark = "办理核验发现异常，提交图书馆复核负责人处理，借阅记录停在原队列 pending_recheck"
		}
	} else {
		if remark == "" {
			remark = "借阅审核主管办理核验通过，借阅登记与逾期处理信息齐全"
		}
	}
	evidence := req.Evidence
	if evidence == "" {
		evidence = "核验单_" + r.ID + ".pdf"
	}
	tx, _ := db.DB.Begin()
	reviewerID := claims.UserID
	reviewerName := claims.Name
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, reviewer_id = ?, reviewer_name = ?,
		remark = ?, latest_evidence = ?, latest_exception_reason = ?, updated_at = ? WHERE id = ?`,
		toStatus, reviewerID, reviewerName, remark, evidence, req.ExceptionReason, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionProcess, claims, fromStatus, toStatus, evidence, req.ExceptionReason, remark, db.DetectMissingFields(r))
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id":        r.ID,
		"status":                  toStatus,
		"latest_evidence":         evidence,
		"latest_exception_reason": req.ExceptionReason,
		"stay_in_queue":           toStatus == model.StatusPendingRecheck,
	})
}

func Recheck(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r, err := getRecordByID(req.BorrowRecordID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
	}
	if r.Status != model.StatusPendingRecheck && r.Status != model.StatusReviewed {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许复核"})
	}
	missing := db.RecalcAndWriteback(r)
	if r.InfoIncomplete {
		evidence, exReason, _ := db.WriteIncompleteBlockTrace(r, missing,
			claims.UserID, claims.Name, claims.Role, model.ActionRecheck,
			req.Evidence, req.ExceptionReason, "")
		actionLabel := "复核"
		return c.JSON(http.StatusOK, map[string]interface{}{
			"borrow_record_id":        r.ID,
			"status":                  r.Status,
			"error":                   "借阅登记、逾期处理信息不齐，借阅记录停在原队列，不能" + actionLabel,
			"info_missing_fields":     missing,
			"latest_evidence":         evidence,
			"latest_exception_reason": exReason,
			"stay_in_queue":           true,
			"blocked":                 true,
			"block_action":            model.ActionRecheck,
			"block_action_label":      actionLabel,
			"info_incomplete":         true,
			"remark":                  r.Remark,
			"updated_at":              time.Now(),
		})
	}
	fromStatus := r.Status
	toStatus := model.StatusRejected
	action := model.ActionReject
	remark := req.Remark
	if req.ExceptionReason == "" {
		toStatus = model.StatusReviewed
		action = model.ActionRecheck
		if remark == "" {
			remark = "图书馆复核负责人复核通过，借阅记录状态回退为已核验可归档"
		}
	} else {
		if remark == "" {
			remark = "图书馆复核负责人复核不通过，借阅记录退回"
		}
	}
	evidence := req.Evidence
	if evidence == "" {
		evidence = "复核意见书_" + r.ID + ".pdf"
	}
	tx, _ := db.DB.Begin()
	archivistID := claims.UserID
	archivistName := claims.Name
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, archivist_id = ?, archivist_name = ?,
		remark = ?, latest_evidence = ?, latest_exception_reason = ?, updated_at = ? WHERE id = ?`,
		toStatus, archivistID, archivistName, remark, evidence, req.ExceptionReason, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, action, claims, fromStatus, toStatus, evidence, req.ExceptionReason, remark, db.DetectMissingFields(r))
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id":        r.ID,
		"status":                  toStatus,
		"latest_evidence":         evidence,
		"latest_exception_reason": req.ExceptionReason,
	})
}

func Archive(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.ActionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	r, err := getRecordByID(req.BorrowRecordID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "借阅记录不存在"})
	}
	if r.Status != model.StatusReviewed {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许归档（仅已核验 reviewed 可归档）"})
	}
	missing := db.RecalcAndWriteback(r)
	if r.InfoIncomplete {
		evidence, exReason, _ := db.WriteIncompleteBlockTrace(r, missing,
			claims.UserID, claims.Name, claims.Role, model.ActionArchive,
			req.Evidence, req.ExceptionReason, "")
		actionLabel := "归档"
		return c.JSON(http.StatusOK, map[string]interface{}{
			"borrow_record_id":        r.ID,
			"status":                  r.Status,
			"error":                   "借阅登记、逾期处理信息不齐，借阅记录停在原队列 reviewed，不能" + actionLabel,
			"info_missing_fields":     missing,
			"latest_evidence":         evidence,
			"latest_exception_reason": exReason,
			"stay_in_queue":           true,
			"blocked":                 true,
			"block_action":            model.ActionArchive,
			"block_action_label":      actionLabel,
			"info_incomplete":         true,
			"remark":                  r.Remark,
			"updated_at":              time.Now(),
		})
	}
	fromStatus := r.Status
	toStatus := model.StatusArchived
	remark := req.Remark
	if remark == "" {
		remark = "图书馆复核负责人归档完成；借阅登记与逾期处理信息齐全"
	}
	evidence := req.Evidence
	if evidence == "" {
		evidence = "归档清单_" + r.ID + ".pdf"
	}
	tx, _ := db.DB.Begin()
	archivistID := claims.UserID
	archivistName := claims.Name
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, archivist_id = ?, archivist_name = ?,
		remark = ?, latest_evidence = ?, latest_exception_reason = ?, updated_at = ? WHERE id = ?`,
		toStatus, archivistID, archivistName, remark, evidence, req.ExceptionReason, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionArchive, claims, fromStatus, toStatus, evidence, req.ExceptionReason, remark, db.DetectMissingFields(r))
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id":        r.ID,
		"status":                  toStatus,
		"latest_evidence":         evidence,
		"latest_exception_reason": req.ExceptionReason,
	})
}

func ListAuditTrails(c echo.Context) error {
	borrowID := c.Param("id")
	rows, err := db.DB.Query(`SELECT id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp, COALESCE(missing_fields_snapshot, '')
		FROM borrow_audit_trails WHERE borrow_record_id = ? ORDER BY timestamp ASC`, borrowID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	list := []model.BorrowAuditTrail{}
	for rows.Next() {
		var at model.BorrowAuditTrail
		var missJSON string
		err := rows.Scan(&at.ID, &at.BorrowRecordID, &at.ActionType, &at.OperatorID,
			&at.OperatorName, &at.OperatorRole, &at.FromStatus, &at.ToStatus,
			&at.Evidence, &at.ExceptionReason, &at.Remark, &at.Timestamp, &missJSON)
		if err == nil {
			if missJSON != "" && missJSON != "[]" {
				json.Unmarshal([]byte(missJSON), &at.MissingFieldsSnapshot)
			}
			list = append(list, at)
		}
	}
	return c.JSON(http.StatusOK, map[string]interface{}{"borrow_audit_trails": list})
}

func GetStats(c echo.Context) error {
	var s model.BorrowStats
	rows, _ := db.DB.Query(`SELECT status, COUNT(*), SUM(CASE WHEN info_incomplete=1 THEN 1 ELSE 0 END),
		SUM(CASE WHEN is_duplicate_blocked=1 THEN 1 ELSE 0 END) FROM borrow_records GROUP BY status`)
	defer rows.Close()
	var incompleteTotal, dupTotal int64
	for rows.Next() {
		var status string
		var cnt int64
		var inc, dup int64
		rows.Scan(&status, &cnt, &inc, &dup)
		s.Total += cnt
		incompleteTotal += inc
		dupTotal += dup
		switch model.BorrowRecordStatus(status) {
		case model.StatusPendingRegistration:
			s.PendingRegistration = cnt
		case model.StatusRegistered:
			s.Registered = cnt
		case model.StatusPendingCorrection:
			s.PendingCorrection = cnt
		case model.StatusUnderReview:
			s.UnderReview = cnt
		case model.StatusReviewed:
			s.Reviewed = cnt
		case model.StatusPendingRecheck:
			s.PendingRecheck = cnt
		case model.StatusArchived:
			s.Archived = cnt
		case model.StatusRejected:
			s.Rejected = cnt
		}
	}
	s.InfoIncomplete = incompleteTotal
	s.DuplicateBlocked = dupTotal
	return c.JSON(http.StatusOK, map[string]interface{}{"borrow_stats": s})
}

func TraceHistory(c echo.Context) error {
	readerCardNo := c.QueryParam("reader_card_no")
	bookISBN := c.QueryParam("book_isbn")
	borrowDate := c.QueryParam("borrow_date")
	recordID := c.QueryParam("borrow_record_id")
	result := map[string]interface{}{}
	result["trace_criteria"] = map[string]interface{}{
		"borrow_record_id": recordID,
		"reader_card_no":   readerCardNo,
		"book_isbn":        bookISBN,
		"borrow_date":      borrowDate,
	}
	var query string
	var args []interface{}
	if recordID != "" {
		query = RECORD_SELECT + ` WHERE id = ? OR historical_record_id = ? ORDER BY created_at ASC`
		args = []interface{}{recordID, recordID}
	} else if readerCardNo != "" && bookISBN != "" && borrowDate != "" {
		query = RECORD_SELECT + ` WHERE reader_card_no = ? AND book_isbn = ? AND borrow_date = ? ORDER BY created_at ASC`
		args = []interface{}{readerCardNo, bookISBN, borrowDate}
	} else {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "追溯入口需要借阅记录ID，或 读者证号+ISBN+借阅日期 三要素"})
	}
	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	records := []model.BorrowRecord{}
	blocked := []map[string]interface{}{}
	interceptReasons := []string{}
	var validRecord *model.BorrowRecord
	for rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err == nil {
			records = append(records, r)
			if r.IsDuplicateBlocked {
				blocked = append(blocked, map[string]interface{}{
					"borrow_record_id":           r.ID,
					"block_reason":               r.BlockReason,
					"historical_borrow_record_id": r.HistoricalRecordID,
					"info_incomplete":            r.InfoIncomplete,
					"info_missing_fields":        r.InfoMissingFields,
					"latest_evidence":            r.LatestEvidence,
					"latest_exception_reason":    r.LatestExceptionReason,
				})
				if r.BlockReason != "" {
					interceptReasons = append(interceptReasons, r.BlockReason)
				}
				if r.LatestExceptionReason != "" {
					interceptReasons = append(interceptReasons, "审计异常："+r.LatestExceptionReason)
				}
			} else {
				validRecord = &r
			}
		}
	}
	result["borrow_records"] = records
	if len(blocked) > 0 {
		result["duplicate_intercepted"] = true
		result["intercept_details"] = blocked
		result["intercept_reasons"] = interceptReasons
	} else {
		result["duplicate_intercepted"] = false
	}
	if validRecord != nil {
		result["valid_borrow_record"] = validRecord
		result["valid_borrow_record_info"] = map[string]interface{}{
			"info_incomplete":            validRecord.InfoIncomplete,
			"info_missing_fields":        validRecord.InfoMissingFields,
			"latest_evidence":            validRecord.LatestEvidence,
			"latest_exception_reason":    validRecord.LatestExceptionReason,
			"is_duplicate_blocked":       validRecord.IsDuplicateBlocked,
			"block_reason":               validRecord.BlockReason,
		}
		atRows, _ := db.DB.Query(`SELECT id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
			from_status, to_status, evidence, exception_reason, remark, timestamp, COALESCE(missing_fields_snapshot, '')
			FROM borrow_audit_trails WHERE borrow_record_id = ? ORDER BY timestamp ASC`, validRecord.ID)
		defer atRows.Close()
		trails := []model.BorrowAuditTrail{}
		for atRows.Next() {
			var at model.BorrowAuditTrail
			var missJSON string
			atRows.Scan(&at.ID, &at.BorrowRecordID, &at.ActionType, &at.OperatorID,
				&at.OperatorName, &at.OperatorRole, &at.FromStatus, &at.ToStatus,
				&at.Evidence, &at.ExceptionReason, &at.Remark, &at.Timestamp, &missJSON)
			if missJSON != "" && missJSON != "[]" {
				json.Unmarshal([]byte(missJSON), &at.MissingFieldsSnapshot)
			}
			trails = append(trails, at)
		}
		result["borrow_audit_trails"] = trails
		statusFlow := []map[string]interface{}{}
		for _, at := range trails {
			statusFlow = append(statusFlow, map[string]interface{}{
				"borrow_audit_trail_id": at.ID,
				"from_status":           at.FromStatus,
				"to_status":             at.ToStatus,
				"action":                at.ActionType,
				"operator_name":         at.OperatorName,
				"operator_role":         at.OperatorRole,
				"evidence":              at.Evidence,
				"exception_reason":      at.ExceptionReason,
				"remark":                at.Remark,
				"timestamp":             at.Timestamp,
			})
		}
		result["borrow_status_flow"] = statusFlow
	}
	return c.JSON(http.StatusOK, result)
}
