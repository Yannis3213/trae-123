package main

import (
	"database/sql"
	"encoding/csv"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ImportRow struct {
	RowIndex    int
	OrderNo     string
	MemberNo    string
	MemberName  string
	Clinic      string
	ServiceType string
	Amount      float64
	Responsible string
	Deadline    string
	Source      string
	Remark      string
	Errors      []string
}

func ImportRoutes(r *gin.RouterGroup) {
	imports := r.Group("/import")
	imports.Use(authMiddleware)
	{
		imports.POST("/upload", importUploadHandler)
		imports.POST("/preview", importPreviewHandler)
		imports.POST("/confirm", importConfirmHandler)
		imports.GET("/batches", listBatchesHandler)
		imports.GET("/batches/:batchNo", getBatchDetailHandler)
		imports.GET("/batches/:batchNo/failures", getBatchFailuresHandler)
		imports.GET("/failures", listAllFailuresHandler)
		imports.GET("/template", downloadTemplateHandler)
	}
}

func importPreviewHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	file, _, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请上传文件"})
		return
	}
	defer file.Close()

	reader := csv.NewReader(file)
	reader.LazyQuotes = true
	reader.TrimLeadingSpace = true

	headers, err := reader.Read()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "读取CSV文件头失败"})
		return
	}

	_ = headers

	rows := []ImportRow{}
	success := 0
	fail := 0
	idx := 1

	for {
		record, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			break
		}
		idx++

		row := ImportRow{
			RowIndex: idx,
			Errors:   []string{},
		}

		if len(record) >= 1 {
			row.OrderNo = strings.TrimSpace(record[0])
		}
		if len(record) >= 2 {
			row.MemberNo = strings.TrimSpace(record[1])
		}
		if len(record) >= 3 {
			row.MemberName = strings.TrimSpace(record[2])
		}
		if len(record) >= 4 {
			row.Clinic = strings.TrimSpace(record[3])
		}
		if len(record) >= 5 {
			row.ServiceType = strings.TrimSpace(record[4])
		}
		if len(record) >= 6 {
			if amt, err := strconv.ParseFloat(strings.TrimSpace(record[5]), 64); err == nil {
				row.Amount = amt
			}
		}
		if len(record) >= 7 {
			row.Responsible = strings.TrimSpace(record[6])
		}
		if len(record) >= 8 {
			row.Deadline = strings.TrimSpace(record[7])
		}
		if len(record) >= 9 {
			row.Remark = strings.TrimSpace(record[8])
		}

		if row.OrderNo == "" {
			row.Errors = append(row.Errors, "订单号不能为空")
		}
		if row.MemberNo == "" {
			row.Errors = append(row.Errors, "会员编号不能为空")
		} else {
			var exists int
			DB.QueryRow("SELECT COUNT(*) FROM members WHERE member_no = ?", row.MemberNo).Scan(&exists)
			if exists == 0 {
				row.Errors = append(row.Errors, "会员编号不存在")
			}
		}
		if !serviceTypeMap[row.ServiceType] {
			row.Errors = append(row.Errors, "服务类型无效："+row.ServiceType)
		}
		if row.Amount <= 0 {
			row.Errors = append(row.Errors, "金额必须大于0")
		}
		if row.Clinic == "" {
			row.Errors = append(row.Errors, "门店不能为空")
		}

		if len(row.Errors) > 0 {
			fail++
		} else {
			success++
		}
		rows = append(rows, row)
	}

	batchNo := fmt.Sprintf("BATCH%s", uuid.New().String()[:8])

	c.JSON(http.StatusOK, gin.H{
		"batchNo":   batchNo,
		"previewed": true,
		"importedBy": currentUser.RealName,
		"total":     len(rows),
		"success":   success,
		"fail":      fail,
		"rows":      rows,
		"warnings": []string{
			"请确认责任人信息，否则无法推进状态",
			"截止时间建议不超过7天",
			"冲突记录将保留原值并提示补正",
		},
	})
}

func importUploadHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	var req struct {
		Rows    []ImportRow `json:"rows"`
		BatchNo string      `json:"batchNo"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	batchNo := req.BatchNo
	if batchNo == "" {
		batchNo = fmt.Sprintf("BATCH%04d", time.Now().Unix()%1000000)
	}

	tx, err := DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer tx.Rollback()

	_, _ = tx.Exec(`
		INSERT INTO import_batches (batch_no, total_count, success_count, fail_count, imported_by, status)
		VALUES (?, ?, ?, ?, ?, 'completed')
	`, batchNo, len(req.Rows), 0, 0, currentUser.RealName)

	successCount := 0
	failCount := 0
	successOrders := []gin.H{}
	failRecords := []gin.H{}

	for _, row := range req.Rows {
		if len(row.Errors) > 0 {
			failCount++
			raw := fmt.Sprintf("order_no=%s,member_no=%s,service_type=%s,amount=%.2f,clinic=%s",
				row.OrderNo, row.MemberNo, row.ServiceType, row.Amount, row.Clinic)
			_, _ = tx.Exec(`
				INSERT INTO import_failures (batch_no, row_index, order_no, member_no, error_reason, raw_data)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchNo, row.RowIndex, row.OrderNo, row.MemberNo, strings.Join(row.Errors, "; "), raw)
			failRecords = append(failRecords, gin.H{
				"rowIndex":    row.RowIndex,
				"orderNo":     row.OrderNo,
				"memberNo":    row.MemberNo,
				"errorReason": strings.Join(row.Errors, "; "),
			})
			continue
		}

		var memberID int64
		var memberNameFromDB string
		tx.QueryRow("SELECT id, name FROM members WHERE member_no = ?", row.MemberNo).Scan(&memberID, &memberNameFromDB)
		if row.MemberName == "" {
			row.MemberName = memberNameFromDB
		}

		storedAmt := float64(int(row.Amount * 0.6))
		consumedAmt := float64(int(row.Amount * 0.4))

		var existingOrderID int64
		err := tx.QueryRow("SELECT id FROM service_orders WHERE order_no = ?", row.OrderNo).Scan(&existingOrderID)
		if err == nil {
			failCount++
			raw := fmt.Sprintf("order_no=%s,member_no=%s,service_type=%s,amount=%.2f", row.OrderNo, row.MemberNo, row.ServiceType, row.Amount)
			_, _ = tx.Exec(`
				INSERT INTO import_failures (batch_no, row_index, order_no, member_no, error_reason, raw_data)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchNo, row.RowIndex, row.OrderNo, row.MemberNo, "订单号已重复，保留原值", raw)
			failRecords = append(failRecords, gin.H{
				"rowIndex":    row.RowIndex,
				"orderNo":     row.OrderNo,
				"memberNo":    row.MemberNo,
				"errorReason": "订单号已重复，保留原值，需要谁补正：请导入人确认是否同一订单",
			})
			continue
		}

		result, err := tx.Exec(`
			INSERT INTO service_orders
			(order_no, member_id, member_no, member_name, clinic, service_type, amount, stored_amount, consumed_amount,
			 status, source, import_batch_no, responsible, deadline, process_opinion, audit_remark, import_note, created_by)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, row.OrderNo, memberID, row.MemberNo, row.MemberName, row.Clinic, row.ServiceType, row.Amount,
			storedAmt, consumedAmt,
			"pending_verify", "batch_import", batchNo, row.Responsible, row.Deadline,
			"", "", row.Remark, currentUser.RealName)
		if err != nil {
			failCount++
			failRecords = append(failRecords, gin.H{
				"rowIndex":    row.RowIndex,
				"orderNo":     row.OrderNo,
				"errorReason": "数据库错误: " + err.Error(),
			})
			continue
		}

		id, _ := result.LastInsertId()
		successCount++
		successOrders = append(successOrders, gin.H{
			"id":        id,
			"orderNo":   row.OrderNo,
			"memberNo":  row.MemberNo,
			"amount":    row.Amount,
			"rowIndex":  row.RowIndex,
		})
	}

	_, _ = tx.Exec("UPDATE import_batches SET success_count = ?, fail_count = ? WHERE batch_no = ?",
		successCount, failCount, batchNo)

	tx.Commit()

	c.JSON(http.StatusOK, gin.H{
		"message":     fmt.Sprintf("导入完成：成功%d条，失败%d条", successCount, failCount),
		"batchNo":     batchNo,
		"total":       len(req.Rows),
		"success":     successCount,
		"fail":        failCount,
		"successList": successOrders,
		"failList":    failRecords,
		"nextAction": gin.H{
			"needVerify":  successCount,
			"tip":         "请前往服务单队列核验责任人、截止时间、处理意见",
			"batchEntry":  fmt.Sprintf("/import/batches/%s", batchNo),
			"failEntry":   fmt.Sprintf("/import/batches/%s/failures", batchNo),
		},
	})
}

func importConfirmHandler(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"message": "确认导入接口（已合并到upload）"})
}

func listBatchesHandler(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	keyword := c.Query("keyword")
	status := c.Query("status")

	query := "SELECT id, batch_no, total_count, success_count, fail_count, imported_by, status, created_at FROM import_batches WHERE 1=1"
	countQuery := "SELECT COUNT(*) FROM import_batches WHERE 1=1"
	var args []interface{}

	if keyword != "" {
		query += " AND (batch_no LIKE ? OR imported_by LIKE ?)"
		countQuery += " AND (batch_no LIKE ? OR imported_by LIKE ?)"
		kw := "%" + keyword + "%"
		args = append(args, kw, kw)
	}
	if status != "" {
		query += " AND status = ?"
		countQuery += " AND status = ?"
		args = append(args, status)
	}

	var total int
	DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " ORDER BY id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id           int64
			batchNo      string
			totalCount   int
			successCount int
			failCount    int
			importedBy   string
			statusVal    string
			createdAt    string
		)
		rows.Scan(&id, &batchNo, &totalCount, &successCount, &failCount, &importedBy, &statusVal, &createdAt)
		list = append(list, gin.H{
			"id":           id,
			"batchNo":      batchNo,
			"totalCount":   totalCount,
			"successCount": successCount,
			"failCount":    failCount,
			"importedBy":   importedBy,
			"status":       statusVal,
			"createdAt":    formatTime(createdAt),
			"successRate":  rate(successCount, totalCount),
		})
	}
	c.JSON(http.StatusOK, gin.H{"list": list, "total": total, "page": page, "pageSize": pageSize})
}

func getBatchDetailHandler(c *gin.Context) {
	batchNo := c.Param("batchNo")

	row := DB.QueryRow(`
		SELECT id, batch_no, total_count, success_count, fail_count, imported_by, status, created_at
		FROM import_batches WHERE batch_no = ?
	`, batchNo)

	var (
		id           int64
		totalCount   int
		successCount int
		failCount    int
		importedBy   string
		statusVal    string
		createdAt    string
	)

	err := row.Scan(&id, &batchNo, &totalCount, &successCount, &failCount, &importedBy, &statusVal, &createdAt)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "批次不存在"})
		return
	}

	orderRows, _ := DB.Query(`
		SELECT id, order_no, member_no, member_name, service_type, amount, status, responsible, deadline,
		       COALESCE(audit_remark,''), COALESCE(correct_role,''), COALESCE(previous_status,''), COALESCE(status_changed_by,'')
		FROM service_orders WHERE import_batch_no = ? ORDER BY id
	`, batchNo)
	defer orderRows.Close()

	orders := []gin.H{}
	for orderRows.Next() {
		var (
			oID              int64
			oNo              string
			mNo              string
			mName            string
			sType            string
			amt              float64
			st               string
			resp             sql.NullString
			dl               sql.NullString
			oAuditRemark     sql.NullString
			oCorrectRole     sql.NullString
			oPreviousStatus  sql.NullString
			oStatusChangedBy sql.NullString
		)
		orderRows.Scan(&oID, &oNo, &mNo, &mName, &sType, &amt, &st, &resp, &dl,
			&oAuditRemark, &oCorrectRole, &oPreviousStatus, &oStatusChangedBy)
		orders = append(orders, gin.H{
			"id":              oID,
			"orderNo":         oNo,
			"memberNo":        mNo,
			"memberName":      mName,
			"serviceType":     sType,
			"amount":          amt,
			"status":          st,
			"statusLabel":     statusMap[st],
			"responsible":     resp.String,
			"deadline":        formatTime(dl.String),
			"auditRemark":     oAuditRemark.String,
			"correctRole":     oCorrectRole.String,
			"previousStatus":  oPreviousStatus.String,
			"statusChangedBy": oStatusChangedBy.String,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"batch": gin.H{
			"id":           id,
			"batchNo":      batchNo,
			"totalCount":   totalCount,
			"successCount": successCount,
			"failCount":    failCount,
			"importedBy":   importedBy,
			"status":       statusVal,
			"createdAt":    formatTime(createdAt),
		},
		"orders":    orders,
		"orderCount": len(orders),
	})
}

func getBatchFailuresHandler(c *gin.Context) {
	batchNo := c.Param("batchNo")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "50"))

	countQuery := "SELECT COUNT(*) FROM import_failures WHERE batch_no = ?"
	var total int
	DB.QueryRow(countQuery, batchNo).Scan(&total)

	offset := (page - 1) * pageSize
	rows, err := DB.Query(`
		SELECT id, row_index, order_no, member_no, error_reason, raw_data, created_at
		FROM import_failures WHERE batch_no = ? ORDER BY id LIMIT ? OFFSET ?
	`, batchNo, pageSize, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id          int64
			rowIndex    int
			orderNo     sql.NullString
			memberNo    sql.NullString
			errorReason string
			rawData     sql.NullString
			createdAt   string
		)
		rows.Scan(&id, &rowIndex, &orderNo, &memberNo, &errorReason, &rawData, &createdAt)
		list = append(list, gin.H{
			"id":          id,
			"rowIndex":    rowIndex,
			"orderNo":     orderNo.String,
			"memberNo":    memberNo.String,
			"errorReason": errorReason,
			"rawData":     rawData.String,
			"createdAt":   formatTime(createdAt),
		})
	}
	c.JSON(http.StatusOK, gin.H{
		"list":     list,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
		"batchNo":  batchNo,
	})
}

func listAllFailuresHandler(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "50"))
	batchNo := c.Query("batchNo")
	keyword := c.Query("keyword")

	query := `
		SELECT f.id, f.row_index, f.order_no, f.member_no, f.error_reason, f.raw_data, f.batch_no, f.created_at,
		       b.success_count, b.fail_count, b.imported_by
		FROM import_failures f
		LEFT JOIN import_batches b ON f.batch_no = b.batch_no
		WHERE 1=1
	`
	countQuery := "SELECT COUNT(*) FROM import_failures f WHERE 1=1"
	var args []interface{}

	if batchNo != "" {
		query += " AND f.batch_no = ?"
		countQuery += " AND f.batch_no = ?"
		args = append(args, batchNo)
	}
	if keyword != "" {
		query += " AND (f.order_no LIKE ? OR f.member_no LIKE ? OR f.error_reason LIKE ? OR f.batch_no LIKE ?)"
		countQuery += " AND (f.order_no LIKE ? OR f.member_no LIKE ? OR f.error_reason LIKE ? OR f.batch_no LIKE ?)"
		kw := "%" + keyword + "%"
		for i := 0; i < 4; i++ {
			args = append(args, kw)
		}
	}

	var total int
	DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " ORDER BY f.id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id            int64
			rowIndex      int
			orderNo       sql.NullString
			memberNo      sql.NullString
			errorReason   string
			rawData       sql.NullString
			bNo           string
			createdAt     string
			successCount  sql.NullInt64
			failCount     sql.NullInt64
			importedBy    sql.NullString
		)
		rows.Scan(&id, &rowIndex, &orderNo, &memberNo, &errorReason, &rawData, &bNo, &createdAt,
			&successCount, &failCount, &importedBy)
		list = append(list, gin.H{
			"id":            id,
			"rowIndex":      rowIndex,
			"orderNo":       orderNo.String,
			"memberNo":      memberNo.String,
			"errorReason":   errorReason,
			"rawData":       rawData.String,
			"batchNo":       bNo,
			"createdAt":     formatTime(createdAt),
			"batchSuccess":  successCount.Int64,
			"batchFail":     failCount.Int64,
			"importedBy":    importedBy.String,
		})
	}
	c.JSON(http.StatusOK, gin.H{"list": list, "total": total, "page": page, "pageSize": pageSize})
}

func downloadTemplateHandler(c *gin.Context) {
	template := "订单号,会员编号,会员姓名,门店,服务类型,金额,责任人,截止时间,备注\n" +
		"SO20260610001,M001,张伟,朝阳门诊,洁牙服务,500,导诊护士-王芳,2026-06-20 18:00,首次到店\n" +
		"SO20260610002,M002,李娜,海淀门诊,储值充值,3000,财务-张静,2026-06-22 18:00,年度储值活动\n"
	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", "attachment; filename=service_order_import_template.csv")
	c.String(http.StatusOK, "\ufeff"+template)
}

func rate(a, b int) float64 {
	if b == 0 {
		return 0
	}
	return float64(a) / float64(b) * 100
}
