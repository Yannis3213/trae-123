package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"after-sales-backend/db"
	"after-sales-backend/middleware"
	"after-sales-backend/models"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
)

type ImportBatchRequest struct {
	Source string                   `json:"source"`
	Orders []map[string]interface{} `json:"orders"`
}

func ImportBatch(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}

	var req ImportBatchRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	if req.Source == "" {
		req.Source = "offline_ledger"
	}

	if len(req.Orders) == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "导入数据不能为空"))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	now := time.Now()
	batchID := "b_" + uuid.New().String()[:8]
	batchNo := fmt.Sprintf("IMP%s%04d", now.Format("20060102150405"), len(req.Orders))

	_, err = tx.Exec(`
		INSERT INTO import_batches (id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark)
		VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
	`, batchID, batchNo, req.Source, "", len(req.Orders), user.Name, now, "批量导入: "+req.Source)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "创建批次失败: "+err.Error()))
	}

	successCount := 0
	failedCount := 0
	results := []models.ImportResult{}

	for idx, orderData := range req.Orders {
		orderNo, _ := orderData["order_no"].(string)
		result := models.ImportResult{OrderNo: orderNo}

		productName, _ := orderData["product_name"].(string)
		buyerName, _ := orderData["buyer_name"].(string)
		refundAmount := 0.0
		if v, ok := orderData["refund_amount"].(float64); ok {
			refundAmount = v
		}

		if orderNo == "" {
			failedCount++
			ec := "MISSING_ORDER_NO"
			em := fmt.Sprintf("第%d条数据缺少售后处理单号", idx+1)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			saveImportResultTx(tx, batchID, result)
			results = append(results, result)
			continue
		}

		var exists int
		tx.QueryRow("SELECT COUNT(*) FROM after_sales_orders WHERE order_no = ?", orderNo).Scan(&exists)
		if exists > 0 {
			failedCount++
			ec := "DUPLICATE_ORDER_NO"
			em := fmt.Sprintf("售后处理单号 [%s] 已存在，重复回填被拦截", orderNo)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			saveImportResultTx(tx, batchID, result)
			results = append(results, result)
			continue
		}

		if productName == "" || buyerName == "" || refundAmount <= 0 {
			failedCount++
			ec := "INCOMPLETE_DATA"
			em := fmt.Sprintf("第%d条数据不完整（商品名称、买家姓名、退款金额必填）", idx+1)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			saveImportResultTx(tx, batchID, result)
			results = append(results, result)
			continue
		}

		liveStreamID, _ := orderData["live_stream_id"].(string)
		productID, _ := orderData["product_id"].(string)
		buyerID, _ := orderData["buyer_id"].(string)
		reason, _ := orderData["reason"].(string)

		orderID := "o_" + uuid.New().String()[:8]

		_, err = tx.Exec(`
			INSERT INTO after_sales_orders
			(id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
			 refund_amount, reason, status, current_handler, version, is_overdue,
			 deadline_at, created_by, created_at, updated_at, import_batch_id)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
		`,
			orderID, orderNo, liveStreamID, productID, productName,
			buyerID, buyerName, refundAmount, reason,
			models.StatusPendingAccept, models.RoleAuditor, 1,
			now.Add(24*time.Hour), user.ID, now, now, batchID,
		)
		if err != nil {
			failedCount++
			ec := "DATA_CONFLICT"
			em := fmt.Sprintf("第%d条数据写入失败：线上线下冲突或覆盖请求被拦截 (%s)", idx+1, err.Error())
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			saveImportResultTx(tx, batchID, result)
			results = append(results, result)
			continue
		}

		successCount++
		result.Success = true
		saveImportResultTx(tx, batchID, result)
		results = append(results, result)

		_, _ = tx.Exec(`
			INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, "an_"+uuid.New().String()[:8], orderID, models.AuditNoteComment,
			fmt.Sprintf("通过批次导入创建 [%s]，来源: %s", batchNo, req.Source),
			user.ID, user.Name, user.Role, now,
		)
	}

	_, err = tx.Exec(`
		UPDATE import_batches SET success_count = ?, failed_count = ? WHERE id = ?
	`, successCount, failedCount, batchID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新批次统计失败"))
	}

	addBatchAuditLogTx(tx, "import", user, len(req.Orders), successCount, failedCount,
		fmt.Sprintf("导入批次: %s, 来源: %s", batchNo, req.Source))

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	batch := models.ImportBatch{
		ID:           batchID,
		BatchNo:      batchNo,
		Source:       req.Source,
		FileName:     "",
		TotalCount:   len(req.Orders),
		SuccessCount: successCount,
		FailedCount:  failedCount,
		ImportedBy:   user.Name,
		ImportedAt:   now,
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"batch":   batch,
		"results": results,
	}))
}

func ListImportBatches(c echo.Context) error {
	rows, err := db.DB.Query(`
		SELECT id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark
		FROM import_batches ORDER BY imported_at DESC
	`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败"))
	}
	defer rows.Close()

	var batches []models.ImportBatch
	for rows.Next() {
		var b models.ImportBatch
		var remark, fileName sql.NullString
		rows.Scan(&b.ID, &b.BatchNo, &b.Source, &fileName, &b.TotalCount, &b.SuccessCount,
			&b.FailedCount, &b.ImportedBy, &b.ImportedAt, &remark)
		if remark.Valid {
			b.Remark = remark.String
		}
		if fileName.Valid {
			b.FileName = fileName.String
		}
		batches = append(batches, b)
	}
	return c.JSON(http.StatusOK, models.SuccessResponse(batches))
}

func GetImportBatchDetail(c echo.Context) error {
	batchID := c.Param("id")

	var b models.ImportBatch
	var remark, fileName sql.NullString
	err := db.DB.QueryRow(`
		SELECT id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark
		FROM import_batches WHERE id = ?
	`, batchID).Scan(&b.ID, &b.BatchNo, &b.Source, &fileName, &b.TotalCount, &b.SuccessCount,
		&b.FailedCount, &b.ImportedBy, &b.ImportedAt, &remark)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "批次不存在"))
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败"))
	}
	if remark.Valid {
		b.Remark = remark.String
	}
	if fileName.Valid {
		b.FileName = fileName.String
	}

	rows, err := db.DB.Query(`
		SELECT order_no, row_num, success, error_code, message
		FROM import_batch_results WHERE batch_id = ? ORDER BY row_num
	`, batchID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询结果失败"))
	}
	defer rows.Close()

	var results []models.ImportResult
	for rows.Next() {
		var r models.ImportResult
		var suc int
		var ec, em sql.NullString
		rows.Scan(&r.OrderNo, &r.RowNum, &suc, &ec, &em)
		r.Success = suc > 0
		if ec.Valid {
			r.ErrorCode = &ec.String
		}
		if em.Valid {
			r.Message = &em.String
		}
		results = append(results, r)
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"batch":   b,
		"results": results,
	}))
}

func saveImportResultTx(tx *sql.Tx, batchID string, r models.ImportResult) {
	suc := 0
	if r.Success {
		suc = 1
	}
	var ec, em *string
	if r.ErrorCode != nil {
		ec = r.ErrorCode
	}
	if r.Message != nil {
		em = r.Message
	}
	_, _ = tx.Exec(`
		INSERT INTO import_batch_results (id, batch_id, order_no, row_num, success, error_code, message, retry_batch_id, original_result_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, '', '', ?)
	`, "ir_"+uuid.New().String()[:8], batchID, r.OrderNo, r.RowNum, suc, ec, em, time.Now())
}
