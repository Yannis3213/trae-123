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
	rows, _ := db.DB.Query(`SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
		return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records
		WHERE reader_card_no = ? AND book_isbn = ? AND borrow_date = ?`, readerCardNo, bookISBN, borrowDate)
	defer rows.Close()
	for rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err == nil && r.ID != excludeID && !r.IsDuplicateBlocked {
			reason := "检测到重复补录：读者证号" + readerCardNo + " + ISBN" + bookISBN + " + 借阅日期" + borrowDate +
				" 已存在（ID: " + r.ID + "），按历史追溯规则拦截，防止覆盖写入"
			return true, reason, &r
		}
	}
	return false, "", nil
}

func ListBorrowRecords(c echo.Context) error {
	claims := middleware.GetClaims(c)
	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	query := `SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
		return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records WHERE 1=1`
	args := []interface{}{}
	if status != "" && status != "all" {
		query += " AND status = ?"
		args = append(args, status)
	}
	if keyword != "" {
		query += " AND (reader_card_no LIKE ? OR reader_name LIKE ? OR book_isbn LIKE ? OR book_title LIKE ? OR id LIKE ?)"
		kw := "%" + keyword + "%"
		for i := 0; i < 5; i++ {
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
	rows, err := db.DB.Query(`SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
		return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records WHERE id = ?`, id)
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

func CreateBorrowRecord(c echo.Context) error {
	claims := middleware.GetClaims(c)
	var req model.BorrowRecord
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	dup, reason, _ := checkDuplicate(req.ReaderCardNo, req.BookISBN, req.BorrowDate, "")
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
		db.DB.QueryRow(q, req.ReaderCardNo, req.BookISBN, req.BorrowDate).Scan(&historicalID)
	} else {
		missing := detectMissingFields(&req)
		if len(missing) == 0 {
			status = model.StatusRegistered
		} else {
			status = model.StatusPendingRegistration
		}
	}
	missingFields, _ := json.Marshal(req.InfoMissingFields)
	registrarID := claims.UserID
	registrarName := claims.Name
	_, err := db.DB.Exec(`INSERT INTO borrow_records (
		id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date, return_date,
		overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, req.ReaderCardNo, req.ReaderName, req.BookISBN, req.BookTitle, req.BorrowDate, req.DueDate,
		req.ReturnDate, req.OverdueDays, req.OverdueFee, status, registrarID, registrarName,
		req.Remark, 0, string(missingFields), now, now, ifEmpty(historicalID),
		boolToInt(isBlocked), blockReason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	atID := "at" + uuid.New().String()[:8]
	action := model.ActionRegister
	fromStatus := model.StatusPendingRegistration
	toStatus := status
	evidence := ""
	exceptionReason := ""
	remark := ""
	if isBlocked {
		action = model.ActionReject
		toStatus = model.StatusPendingRegistration
		evidence = "查重报告_" + id + ".txt"
		exceptionReason = "重复补录拦截"
		remark = blockReason
	} else {
		if len(req.InfoMissingFields) > 0 {
			remark = "信息不齐，停在原队列 pending_registration，等待补正"
			exceptionReason = "信息缺失: " + strings.Join(req.InfoMissingFields, ",")
		} else {
			remark = "借阅记录登记完成，资料齐全"
		}
	}
	_, err = db.DB.Exec(`INSERT INTO borrow_audit_trails (
		id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		atID, id, action, claims.UserID, claims.Name, claims.Role,
		fromStatus, toStatus, evidence, exceptionReason, remark, now)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	result := map[string]interface{}{
		"borrow_record_id": id,
		"status":           toStatus,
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

func detectMissingFields(r *model.BorrowRecord) []string {
	missing := []string{}
	if r.ReaderCardNo == "" {
		missing = append(missing, "reader_card_no")
	}
	if r.ReaderName == "" {
		missing = append(missing, "reader_name")
	}
	if r.BookISBN == "" {
		missing = append(missing, "book_isbn")
	}
	if r.BookTitle == "" {
		missing = append(missing, "book_title")
	}
	if r.BorrowDate == "" {
		missing = append(missing, "borrow_date")
	}
	if r.DueDate == "" {
		missing = append(missing, "due_date")
	}
	if r.OverdueDays != nil && *r.OverdueDays > 0 {
		if r.OverdueFee == nil {
			missing = append(missing, "overdue_fee")
		}
	}
	r.InfoMissingFields = missing
	r.InfoIncomplete = len(missing) > 0
	return missing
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
	from, to model.BorrowRecordStatus, evidence, exReason, remark string) (string, error) {
	atID := "at" + uuid.New().String()[:8]
	_, err := tx.Exec(`INSERT INTO borrow_audit_trails (
		id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		atID, borrowID, action, claims.UserID, claims.Name, claims.Role,
		from, to, evidence, exReason, remark, time.Now())
	return atID, err
}

func getRecordByID(id string) (*model.BorrowRecord, error) {
	rows, err := db.DB.Query(`SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
		return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
		archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
		historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records WHERE id = ?`, id)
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
	if r.Status != model.StatusRegistered && r.Status != model.StatusPendingCorrection {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许发起补正"})
	}
	if len(req.MissingFields) == 0 {
		req.MissingFields = r.InfoMissingFields
	}
	if len(req.MissingFields) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请指定需要补正的缺失字段"})
	}
	tx, _ := db.DB.Begin()
	fromStatus := r.Status
	toStatus := model.StatusPendingCorrection
	missingJSON, _ := json.Marshal(req.MissingFields)
	remark := req.Remark
	if remark == "" {
		remark = "借阅登记、逾期处理信息不齐，停在原队列 pending_correction 等待补正，不流转"
	}
	exReason := req.ExceptionReason
	if exReason == "" {
		exReason = "信息不齐: " + strings.Join(req.MissingFields, ",")
	}
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, info_incomplete = 1, info_missing_fields = ?,
		remark = ?, updated_at = ? WHERE id = ?`,
		toStatus, string(missingJSON), remark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionRequestCorrect, claims, fromStatus, toStatus,
		req.Evidence, exReason, remark)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id": r.ID,
		"status":           toStatus,
		"info_missing_fields": req.MissingFields,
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
	if v, ok := ud["overdue_days"].(float64); ok {
		d := int(v)
		r.OverdueDays = &d
	}
	if v, ok := ud["overdue_fee"].(float64); ok {
		r.OverdueFee = &v
	}
	if v, ok := ud["remark"].(string); ok {
		r.Remark = v
	}
	fromStatus := r.Status
	toStatus := model.StatusRegistered
	missing := detectMissingFields(r)
	if len(missing) > 0 {
		toStatus = model.StatusPendingCorrection
	}
	tx, _ := db.DB.Begin()
	missingJSON, _ := json.Marshal(missing)
	_, err = tx.Exec(`UPDATE borrow_records SET 
		reader_card_no = ?, reader_name = ?, book_isbn = ?, book_title = ?, borrow_date = ?, due_date = ?,
		return_date = ?, overdue_days = ?, overdue_fee = ?, status = ?, info_incomplete = ?, info_missing_fields = ?,
		remark = ?, updated_at = ? WHERE id = ?`,
		r.ReaderCardNo, r.ReaderName, r.BookISBN, r.BookTitle, r.BorrowDate, r.DueDate,
		r.ReturnDate, r.OverdueDays, r.OverdueFee, toStatus, boolToInt(len(missing) > 0), string(missingJSON),
		r.Remark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	remark := req.Remark
	if remark == "" {
		if len(missing) == 0 {
			remark = "补正完成，信息齐全，借阅记录恢复正常流转"
		} else {
			remark = "部分补正，仍有缺失，借阅记录继续停在原队列 pending_correction"
		}
	}
	writeAudit(tx, r.ID, model.ActionCorrect, claims, fromStatus, toStatus,
		req.Evidence, req.ExceptionReason, remark)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id": r.ID,
		"status":           toStatus,
		"info_missing_fields": missing,
		"info_incomplete": len(missing) > 0,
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
	if r.InfoIncomplete {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": "借阅登记、逾期处理信息不齐，借阅记录停在原队列，不能办理核验",
			"info_missing_fields": r.InfoMissingFields,
		})
	}
	if r.Status != model.StatusRegistered && r.Status != model.StatusUnderReview {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许办理核验"})
	}
	fromStatus := r.Status
	toStatus := model.StatusReviewed
	remark := req.Remark
	if remark == "" {
		remark = "借阅审核主管办理核验完成"
	}
	if req.ExceptionReason != "" {
		toStatus = model.StatusPendingRecheck
		if remark == "借阅审核主管办理核验完成" {
			remark = "核验发现异常，提交图书馆复核负责人处理"
		}
	}
	tx, _ := db.DB.Begin()
	reviewerID := claims.UserID
	reviewerName := claims.Name
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, reviewer_id = ?, reviewer_name = ?,
		remark = ?, updated_at = ? WHERE id = ?`,
		toStatus, reviewerID, reviewerName, remark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionProcess, claims, fromStatus, toStatus,
		req.Evidence, req.ExceptionReason, remark)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id": r.ID,
		"status":           toStatus,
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
			remark = "图书馆复核负责人复核不通过，借阅记录被退回"
		}
	}
	tx, _ := db.DB.Begin()
	archivistID := claims.UserID
	archivistName := claims.Name
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, archivist_id = ?, archivist_name = ?,
		remark = ?, updated_at = ? WHERE id = ?`,
		toStatus, archivistID, archivistName, remark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, action, claims, fromStatus, toStatus,
		req.Evidence, req.ExceptionReason, remark)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id": r.ID,
		"status":           toStatus,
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
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前借阅记录状态不允许归档"})
	}
	if r.InfoIncomplete {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": "借阅登记、逾期处理信息不齐，借阅记录停在原队列，不能归档",
			"info_missing_fields": r.InfoMissingFields,
		})
	}
	fromStatus := r.Status
	toStatus := model.StatusArchived
	tx, _ := db.DB.Begin()
	archivistID := claims.UserID
	archivistName := claims.Name
	remark := req.Remark
	if remark == "" {
		remark = "图书馆复核负责人完成归档"
	}
	_, err = tx.Exec(`UPDATE borrow_records SET status = ?, archivist_id = ?, archivist_name = ?,
		remark = ?, updated_at = ? WHERE id = ?`,
		toStatus, archivistID, archivistName, remark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	writeAudit(tx, r.ID, model.ActionArchive, claims, fromStatus, toStatus,
		req.Evidence, req.ExceptionReason, remark)
	tx.Commit()
	return c.JSON(http.StatusOK, map[string]interface{}{
		"borrow_record_id": r.ID,
		"status":           toStatus,
	})
}

func ListAuditTrails(c echo.Context) error {
	borrowID := c.Param("id")
	rows, err := db.DB.Query(`SELECT id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		from_status, to_status, evidence, exception_reason, remark, timestamp
		FROM borrow_audit_trails WHERE borrow_record_id = ? ORDER BY timestamp ASC`, borrowID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	list := []model.BorrowAuditTrail{}
	for rows.Next() {
		var at model.BorrowAuditTrail
		err := rows.Scan(&at.ID, &at.BorrowRecordID, &at.ActionType, &at.OperatorID,
			&at.OperatorName, &at.OperatorRole, &at.FromStatus, &at.ToStatus,
			&at.Evidence, &at.ExceptionReason, &at.Remark, &at.Timestamp)
		if err == nil {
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
		"reader_card_no": readerCardNo,
		"book_isbn":      bookISBN,
		"borrow_date":    borrowDate,
		"borrow_record_id": recordID,
	}
	var query string
	var args []interface{}
	if recordID != "" {
		query = `SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
			return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
			archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
			historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records
			WHERE id = ? OR historical_record_id = ?`
		args = []interface{}{recordID, recordID}
	} else if readerCardNo != "" && bookISBN != "" && borrowDate != "" {
		query = `SELECT id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date,
			return_date, overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
			archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
			historical_record_id, is_duplicate_blocked, block_reason FROM borrow_records
			WHERE reader_card_no = ? AND book_isbn = ? AND borrow_date = ?
			ORDER BY created_at ASC`
		args = []interface{}{readerCardNo, bookISBN, borrowDate}
	} else {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "追溯入口需要借阅记录ID 或 读者证号+ISBN+借阅日期 三要素"})
	}
	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	records := []model.BorrowRecord{}
	blocked := []map[string]interface{}{}
	var validRecord *model.BorrowRecord
	for rows.Next() {
		r, err := db.ScanBorrowRecord(rows)
		if err == nil {
			records = append(records, r)
			if r.IsDuplicateBlocked {
				blocked = append(blocked, map[string]interface{}{
					"borrow_record_id":          r.ID,
					"block_reason":              r.BlockReason,
					"historical_borrow_record_id": r.HistoricalRecordID,
				})
			} else {
				validRecord = &r
			}
		}
	}
	result["borrow_records"] = records
	if len(blocked) > 0 {
		result["duplicate_intercepted"] = true
		result["intercept_details"] = blocked
		interceptReasons := []string{}
		for _, b := range blocked {
			interceptReasons = append(interceptReasons, b["block_reason"].(string))
		}
		result["intercept_reasons"] = interceptReasons
	} else {
		result["duplicate_intercepted"] = false
	}
	if validRecord != nil {
		result["valid_borrow_record"] = validRecord
		atRows, _ := db.DB.Query(`SELECT id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
			from_status, to_status, evidence, exception_reason, remark, timestamp
			FROM borrow_audit_trails WHERE borrow_record_id = ? ORDER BY timestamp ASC`, validRecord.ID)
		defer atRows.Close()
		trails := []model.BorrowAuditTrail{}
		for atRows.Next() {
			var at model.BorrowAuditTrail
			atRows.Scan(&at.ID, &at.BorrowRecordID, &at.ActionType, &at.OperatorID,
				&at.OperatorName, &at.OperatorRole, &at.FromStatus, &at.ToStatus,
				&at.Evidence, &at.ExceptionReason, &at.Remark, &at.Timestamp)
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
				"timestamp":             at.Timestamp,
			})
		}
		result["borrow_status_flow"] = statusFlow
	}
	return c.JSON(http.StatusOK, result)
}
