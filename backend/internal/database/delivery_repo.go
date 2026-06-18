package database

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"time"

	"central-kitchen-delivery/internal/models"

	"github.com/google/uuid"
)

func parseTags(rows *sql.Rows, tags *[]string) error {
	var tagsJSON string
	if err := rows.Scan(&tagsJSON); err != nil {
		return err
	}
	if tagsJSON == "" {
		tagsJSON = "[]"
	}
	return json.Unmarshal([]byte(tagsJSON), tags)
}

func GetDeliveryOrders(status string, priority string, handler string) ([]models.DeliveryOrder, error) {
	query := `SELECT id, order_no, store_name, delivery_date, total_amount, status, 
		responsible_person, priority, deadline, current_handler, exception_tags, 
		loading_detail, sign_detail, difference_note, result, return_reason, 
		audit_remark, version, created_at, updated_at 
		FROM delivery_orders WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if status != "" {
		query += fmt.Sprintf(" AND status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}
	if priority != "" {
		query += fmt.Sprintf(" AND priority = $%d", argIdx)
		args = append(args, priority)
		argIdx++
	}
	if handler != "" {
		query += fmt.Sprintf(" AND current_handler = $%d", argIdx)
		args = append(args, handler)
		argIdx++
	}
	query += " ORDER BY created_at DESC"

	rows, err := DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	orders := []models.DeliveryOrder{}
	for rows.Next() {
		var d models.DeliveryOrder
		var tagsJSON string
		err := rows.Scan(&d.ID, &d.OrderNo, &d.StoreName, &d.DeliveryDate, &d.TotalAmount,
			&d.Status, &d.ResponsiblePerson, &d.Priority, &d.Deadline, &d.CurrentHandler,
			&tagsJSON, &d.LoadingDetail, &d.SignDetail, &d.DifferenceNote, &d.Result,
			&d.ReturnReason, &d.AuditRemark, &d.Version, &d.CreatedAt, &d.UpdatedAt)
		if err != nil {
			return nil, err
		}
		if tagsJSON == "" {
			tagsJSON = "[]"
		}
		json.Unmarshal([]byte(tagsJSON), &d.ExceptionTags)
		orders = append(orders, d)
	}
	return orders, nil
}

func GetDeliveryOrderByID(id string) (*models.DeliveryOrder, error) {
	var d models.DeliveryOrder
	var tagsJSON string
	err := DB.QueryRow(`SELECT id, order_no, store_name, delivery_date, total_amount, status, 
		responsible_person, priority, deadline, current_handler, exception_tags, 
		loading_detail, sign_detail, difference_note, result, return_reason, 
		audit_remark, version, created_at, updated_at 
		FROM delivery_orders WHERE id = ?`, id).Scan(
		&d.ID, &d.OrderNo, &d.StoreName, &d.DeliveryDate, &d.TotalAmount,
		&d.Status, &d.ResponsiblePerson, &d.Priority, &d.Deadline, &d.CurrentHandler,
		&tagsJSON, &d.LoadingDetail, &d.SignDetail, &d.DifferenceNote, &d.Result,
		&d.ReturnReason, &d.AuditRemark, &d.Version, &d.CreatedAt, &d.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	if tagsJSON == "" {
		tagsJSON = "[]"
	}
	json.Unmarshal([]byte(tagsJSON), &d.ExceptionTags)
	return &d, nil
}

func GetDeliveryOrderByOrderNo(orderNo string) (*models.DeliveryOrder, error) {
	var d models.DeliveryOrder
	var tagsJSON string
	err := DB.QueryRow(`SELECT id, order_no, store_name, delivery_date, total_amount, status, 
		responsible_person, priority, deadline, current_handler, exception_tags, 
		loading_detail, sign_detail, difference_note, result, return_reason, 
		audit_remark, version, created_at, updated_at 
		FROM delivery_orders WHERE order_no = ?`, orderNo).Scan(
		&d.ID, &d.OrderNo, &d.StoreName, &d.DeliveryDate, &d.TotalAmount,
		&d.Status, &d.ResponsiblePerson, &d.Priority, &d.Deadline, &d.CurrentHandler,
		&tagsJSON, &d.LoadingDetail, &d.SignDetail, &d.DifferenceNote, &d.Result,
		&d.ReturnReason, &d.AuditRemark, &d.Version, &d.CreatedAt, &d.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	if tagsJSON == "" {
		tagsJSON = "[]"
	}
	json.Unmarshal([]byte(tagsJSON), &d.ExceptionTags)
	return &d, nil
}

func UpdateDeliveryOrder(d *models.DeliveryOrder) error {
	tagsJSON, _ := json.Marshal(d.ExceptionTags)
	_, err := DB.Exec(`UPDATE delivery_orders SET 
		responsible_person = ?, priority = ?, deadline = ?, current_handler = ?, 
		exception_tags = ?, loading_detail = ?, sign_detail = ?, difference_note = ?, 
		result = ?, return_reason = ?, audit_remark = ?, status = ?, version = ?, updated_at = ?
		WHERE id = ?`,
		d.ResponsiblePerson, d.Priority, d.Deadline, d.CurrentHandler, string(tagsJSON),
		d.LoadingDetail, d.SignDetail, d.DifferenceNote, d.Result, d.ReturnReason,
		d.AuditRemark, string(d.Status), d.Version, time.Now(), d.ID)
	return err
}

func UpdateDeliveryOrderStatus(id string, status models.DeliveryStatus, result string, returnReason string, auditRemark string, version int) error {
	_, err := DB.Exec(`UPDATE delivery_orders SET 
		status = ?, result = ?, return_reason = ?, audit_remark = ?, version = ?, updated_at = ?
		WHERE id = ?`,
		string(status), result, returnReason, auditRemark, version, time.Now(), id)
	return err
}

func CreateAuditTrail(trail *models.AuditTrail) error {
	trail.ID = uuid.NewString()
	trail.CreatedAt = time.Now()
	_, err := DB.Exec(`INSERT INTO audit_trails 
		(id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		trail.ID, trail.DeliveryID, trail.Action, trail.OldStatus, trail.NewStatus,
		trail.OperatorID, trail.OperatorName, string(trail.OperatorRole), trail.Remark, trail.CreatedAt)
	return err
}

func GetAuditTrails(deliveryID string) ([]models.AuditTrail, error) {
	rows, err := DB.Query(`SELECT id, delivery_id, action, old_status, new_status, 
		operator_id, operator_name, operator_role, remark, created_at 
		FROM audit_trails WHERE delivery_id = ? ORDER BY created_at DESC`, deliveryID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	trails := []models.AuditTrail{}
	for rows.Next() {
		var t models.AuditTrail
		var roleStr string
		err := rows.Scan(&t.ID, &t.DeliveryID, &t.Action, &t.OldStatus, &t.NewStatus,
			&t.OperatorID, &t.OperatorName, &roleStr, &t.Remark, &t.CreatedAt)
		if err != nil {
			return nil, err
		}
		t.OperatorRole = models.Role(roleStr)
		trails = append(trails, t)
	}
	return trails, nil
}

func GetAttachments(deliveryID string) ([]models.Attachment, error) {
	rows, err := DB.Query(`SELECT id, delivery_id, file_name, file_type, file_url, 
		uploaded_by, uploaded_at, category FROM attachments WHERE delivery_id = ? ORDER BY uploaded_at DESC`, deliveryID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	atts := []models.Attachment{}
	for rows.Next() {
		var a models.Attachment
		err := rows.Scan(&a.ID, &a.DeliveryID, &a.FileName, &a.FileType, &a.FileURL,
			&a.UploadedBy, &a.UploadedAt, &a.Category)
		if err != nil {
			return nil, err
		}
		atts = append(atts, a)
	}
	return atts, nil
}

func CreateAttachment(a *models.Attachment) error {
	a.ID = uuid.NewString()
	a.UploadedAt = time.Now()
	_, err := DB.Exec(`INSERT INTO attachments 
		(id, delivery_id, file_name, file_type, file_url, uploaded_by, uploaded_at, category)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		a.ID, a.DeliveryID, a.FileName, a.FileType, a.FileURL, a.UploadedBy, a.UploadedAt, a.Category)
	return err
}

func GetImportRecords() ([]models.ImportRecord, error) {
	rows, err := DB.Query(`SELECT id, batch_no, imported_at, imported_by, total_count, 
		success_count, failure_count, retry_count, file_name FROM import_records ORDER BY imported_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := []models.ImportRecord{}
	for rows.Next() {
		var r models.ImportRecord
		err := rows.Scan(&r.ID, &r.BatchNo, &r.ImportedAt, &r.ImportedBy, &r.TotalCount,
			&r.SuccessCount, &r.FailureCount, &r.RetryCount, &r.FileName)
		if err != nil {
			return nil, err
		}
		records = append(records, r)
	}
	return records, nil
}

func GetImportRecordByID(id string) (*models.ImportRecord, error) {
	var r models.ImportRecord
	err := DB.QueryRow(`SELECT id, batch_no, imported_at, imported_by, total_count, 
		success_count, failure_count, retry_count, file_name FROM import_records WHERE id = ?`, id).Scan(
		&r.ID, &r.BatchNo, &r.ImportedAt, &r.ImportedBy, &r.TotalCount,
		&r.SuccessCount, &r.FailureCount, &r.RetryCount, &r.FileName,
	)
	if err != nil {
		return nil, err
	}
	return &r, nil
}

func GetImportDetails(recordID string) ([]models.ImportDetail, error) {
	rows, err := DB.Query(`SELECT id, import_record_id, delivery_id, order_no, result_type, 
		success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data
		FROM import_details WHERE import_record_id = ? ORDER BY row_index`, recordID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	details := []models.ImportDetail{}
	for rows.Next() {
		var d models.ImportDetail
		var deliveryID, origDetailID, rawRowData sql.NullString
		var success int
		var isRetry int
		err := rows.Scan(&d.ID, &d.ImportRecordID, &deliveryID, &d.OrderNo, &d.ResultType,
			&success, &d.ErrorMessage, &d.RowIndex, &d.ProcessedAt, &isRetry, &origDetailID, &rawRowData)
		if err != nil {
			return nil, err
		}
		if deliveryID.Valid {
			d.DeliveryID = deliveryID.String
		}
		if origDetailID.Valid {
			d.OriginalDetailID = origDetailID.String
		}
		if rawRowData.Valid {
			d.RawRowData = rawRowData.String
		}
		d.Success = success == 1
		d.IsRetry = isRetry == 1
		details = append(details, d)
	}
	return details, nil
}

func CreateDeliveryOrder(d *models.DeliveryOrder) error {
	d.ID = uuid.NewString()
	d.Version = 1
	d.CreatedAt = time.Now()
	d.UpdatedAt = time.Now()
	tagsJSON, _ := json.Marshal(d.ExceptionTags)
	_, err := DB.Exec(`INSERT INTO delivery_orders 
		(id, order_no, store_name, delivery_date, total_amount, status, responsible_person, 
		priority, deadline, current_handler, exception_tags, loading_detail, sign_detail, 
		difference_note, result, return_reason, audit_remark, version, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		d.ID, d.OrderNo, d.StoreName, d.DeliveryDate, d.TotalAmount, string(d.Status),
		d.ResponsiblePerson, string(d.Priority), d.Deadline, d.CurrentHandler, string(tagsJSON),
		d.LoadingDetail, d.SignDetail, d.DifferenceNote, d.Result, d.ReturnReason,
		d.AuditRemark, d.Version, d.CreatedAt, d.UpdatedAt,
	)
	return err
}

func CreateImportRecordAndDetails(record *models.ImportRecord, details []models.ImportDetail) error {
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	record.ID = uuid.NewString()
	record.ImportedAt = time.Now()
	_, err = tx.Exec(`INSERT INTO import_records 
		(id, batch_no, imported_at, imported_by, total_count, success_count, failure_count, retry_count, file_name)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		record.ID, record.BatchNo, record.ImportedAt, record.ImportedBy,
		record.TotalCount, record.SuccessCount, record.FailureCount, record.RetryCount, record.FileName,
	)
	if err != nil {
		return err
	}

	for i := range details {
		d := &details[i]
		d.ID = uuid.NewString()
		d.ImportRecordID = record.ID
		d.ProcessedAt = time.Now()
		var deliveryID *string
		if d.DeliveryID != "" {
			deliveryID = &d.DeliveryID
		}
		var origDetailID *string
		if d.OriginalDetailID != "" {
			origDetailID = &d.OriginalDetailID
		}
		var rawRowData *string
		if d.RawRowData != "" {
			rawRowData = &d.RawRowData
		}
		_, err := tx.Exec(`INSERT INTO import_details 
			(id, import_record_id, delivery_id, order_no, result_type, success, error_message, 
			row_index, processed_at, is_retry, original_detail_id, raw_row_data)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			d.ID, d.ImportRecordID, deliveryID, d.OrderNo, string(d.ResultType),
			map[bool]int{true: 1, false: 0}[d.Success], d.ErrorMessage,
			d.RowIndex, d.ProcessedAt, map[bool]int{true: 1, false: 0}[d.IsRetry], origDetailID, rawRowData,
		)
		if err != nil {
			return err
		}
	}

	return tx.Commit()
}

func IncrementImportRetryCount(recordID string) error {
	_, err := DB.Exec("UPDATE import_records SET retry_count = retry_count + 1 WHERE id = ?", recordID)
	return err
}

func DeleteAttachment(id string) error {
	_, err := DB.Exec("DELETE FROM attachments WHERE id = ?", id)
	return err
}
