package repository

import (
	"database/sql"
	"fmt"
	"strings"

	"fresh-purchase-server/internal/model"
)

type OrderRepo struct {
	db *sql.DB
}

func NewOrderRepo(db *sql.DB) *OrderRepo {
	return &OrderRepo{db: db}
}

func (r *OrderRepo) ListOrders(query model.OrderListQuery) ([]model.PurchaseOrder, int64, error) {
	var conditions []string
	var args []interface{}

	if query.Status != "" {
		conditions = append(conditions, "po.status = ?")
		args = append(args, query.Status)
	}
	supplier := query.Supplier
	if supplier == "" {
		supplier = query.SupplierName
	}
	if supplier != "" {
		conditions = append(conditions, "po.supplier_name LIKE ?")
		args = append(args, "%"+supplier+"%")
	}
	dateFrom := query.DateFrom
	if dateFrom == "" {
		dateFrom = query.StartDate
	}
	if dateFrom != "" {
		conditions = append(conditions, "po.created_at >= ?")
		args = append(args, dateFrom+" 00:00:00")
	}
	dateTo := query.DateTo
	if dateTo == "" {
		dateTo = query.EndDate
	}
	if dateTo != "" {
		conditions = append(conditions, "po.created_at <= ?")
		args = append(args, dateTo+" 23:59:59")
	}
	if query.CreatedBy > 0 {
		conditions = append(conditions, "po.created_by = ?")
		args = append(args, query.CreatedBy)
	}
	if query.FailureType != "" {
		conditions = append(conditions, "EXISTS (SELECT 1 FROM failure_records fr WHERE fr.order_id = po.id AND fr.failure_type = ?)")
		args = append(args, query.FailureType)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int64
	countSQL := fmt.Sprintf("SELECT COUNT(*) FROM purchase_orders po %s", whereClause)
	err := r.db.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	if query.Page < 1 {
		query.Page = 1
	}
	if query.PageSize < 1 {
		query.PageSize = 10
	}
	offset := (query.Page - 1) * query.PageSize

	listSQL := fmt.Sprintf(
		"SELECT po.id, po.order_no, po.supplier_name, po.amount, po.status, po.created_by, po.is_demo, po.created_at, po.updated_at, u.display_name, fr.failure_type, fr.description FROM purchase_orders po LEFT JOIN users u ON po.created_by = u.id LEFT JOIN failure_records fr ON fr.id = (SELECT id FROM failure_records WHERE order_id = po.id ORDER BY occurred_at DESC, id DESC LIMIT 1) %s ORDER BY po.created_at DESC LIMIT ? OFFSET ?",
		whereClause,
	)
	listArgs := append(args, query.PageSize, offset)

	rows, err := r.db.Query(listSQL, listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	statusMap := map[string]string{
		"pending_verify": "待核验",
		"verify_failed":  "核验失败",
		"verify_passed":  "核验完成",
		"reviewed":       "已复核",
		"archived":       "已归档",
		"rejected":       "已退回",
	}

	var orders []model.PurchaseOrder
	for rows.Next() {
		var o model.PurchaseOrder
		var createdByName sql.NullString
		var isDemoInt int
		var failureType sql.NullString
		var failureSummary sql.NullString
		if err := rows.Scan(&o.ID, &o.OrderNo, &o.SupplierName, &o.Amount, &o.Status, &o.CreatedBy, &isDemoInt, &o.CreatedAt, &o.UpdatedAt, &createdByName, &failureType, &failureSummary); err != nil {
			return nil, 0, err
		}
		if createdByName.Valid {
			o.CreatedByName = createdByName.String
		}
		if failureType.Valid {
			o.FailureType = failureType.String
		}
		if failureSummary.Valid {
			o.FailureSummary = failureSummary.String
		}
		o.IsDemo = isDemoInt == 1
		o.StatusLabel = statusMap[o.Status]
		orders = append(orders, o)
	}
	return orders, total, nil
}

func (r *OrderRepo) GetOrderByID(id int64) (*model.PurchaseOrder, error) {
	var o model.PurchaseOrder
	var isDemoInt int
	err := r.db.QueryRow(
		"SELECT id, order_no, supplier_name, amount, status, created_by, is_demo, created_at, updated_at FROM purchase_orders WHERE id = ?",
		id,
	).Scan(&o.ID, &o.OrderNo, &o.SupplierName, &o.Amount, &o.Status, &o.CreatedBy, &isDemoInt, &o.CreatedAt, &o.UpdatedAt)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	o.IsDemo = isDemoInt == 1
	return &o, nil
}

func (r *OrderRepo) CreateOrder(order *model.PurchaseOrder) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO purchase_orders (order_no, supplier_name, amount, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		order.OrderNo, order.SupplierName, order.Amount, order.Status, order.CreatedBy, order.CreatedAt, order.UpdatedAt,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) UpdateOrderStatus(id int64, status string) error {
	_, err := r.db.Exec(
		"UPDATE purchase_orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
		status, id,
	)
	return err
}

func (r *OrderRepo) UpdateOrderAmount(id int64, amount float64) error {
	_, err := r.db.Exec(
		"UPDATE purchase_orders SET amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
		amount, id,
	)
	return err
}

func (r *OrderRepo) GetOrderRecords(orderID int64) ([]model.OrderRecord, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, record_type, source, submitted_by, submitted_at, content FROM order_records WHERE order_id = ? ORDER BY submitted_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []model.OrderRecord
	for rows.Next() {
		var rec model.OrderRecord
		if err := rows.Scan(&rec.ID, &rec.OrderID, &rec.RecordType, &rec.Source, &rec.SubmittedBy, &rec.SubmittedAt, &rec.Content); err != nil {
			return nil, err
		}
		records = append(records, rec)
	}
	return records, nil
}

func (r *OrderRepo) CreateOrderRecord(record *model.OrderRecord) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO order_records (order_id, record_type, source, submitted_by, submitted_at, content) VALUES (?, ?, ?, ?, ?, ?)",
		record.OrderID, record.RecordType, record.Source, record.SubmittedBy, record.SubmittedAt, record.Content,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetOrderItems(orderID int64) ([]model.OrderItem, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, record_id, product_name, quantity, unit, unit_price FROM order_items WHERE order_id = ? ORDER BY id ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []model.OrderItem
	for rows.Next() {
		var item model.OrderItem
		if err := rows.Scan(&item.ID, &item.OrderID, &item.RecordID, &item.ProductName, &item.Quantity, &item.Unit, &item.UnitPrice); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, nil
}

func (r *OrderRepo) CreateOrderItem(item *model.OrderItem) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO order_items (order_id, record_id, product_name, quantity, unit, unit_price) VALUES (?, ?, ?, ?, ?, ?)",
		item.OrderID, item.RecordID, item.ProductName, item.Quantity, item.Unit, item.UnitPrice,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetOrderTraces(orderID int64) ([]model.OrderTrace, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, action, operator_id, operator_name, operator_role, operated_at, detail FROM order_traces WHERE order_id = ? ORDER BY operated_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var traces []model.OrderTrace
	for rows.Next() {
		var t model.OrderTrace
		if err := rows.Scan(&t.ID, &t.OrderID, &t.Action, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.OperatedAt, &t.Detail); err != nil {
			return nil, err
		}
		traces = append(traces, t)
	}
	return traces, nil
}

func (r *OrderRepo) CreateOrderTrace(trace *model.OrderTrace) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO order_traces (order_id, action, operator_id, operator_name, operator_role, operated_at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
		trace.OrderID, trace.Action, trace.OperatorID, trace.OperatorName, trace.OperatorRole, trace.OperatedAt, trace.Detail,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetFailureRecords(orderID int64) ([]model.FailureRecord, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, trace_id, failure_type, description, occurred_at, resolved FROM failure_records WHERE order_id = ? ORDER BY occurred_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var failures []model.FailureRecord
	for rows.Next() {
		var f model.FailureRecord
		var resolvedInt int
		if err := rows.Scan(&f.ID, &f.OrderID, &f.TraceID, &f.FailureType, &f.Description, &f.OccurredAt, &resolvedInt); err != nil {
			return nil, err
		}
		f.Resolved = resolvedInt == 1
		failures = append(failures, f)
	}
	return failures, nil
}

func (r *OrderRepo) CreateFailureRecord(failure *model.FailureRecord) (int64, error) {
	resolvedInt := 0
	if failure.Resolved {
		resolvedInt = 1
	}
	res, err := r.db.Exec(
		"INSERT INTO failure_records (order_id, trace_id, failure_type, description, occurred_at, resolved) VALUES (?, ?, ?, ?, ?, ?)",
		failure.OrderID, failure.TraceID, failure.FailureType, failure.Description, failure.OccurredAt, resolvedInt,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetEvidenceSummaries(orderID int64) ([]model.EvidenceSummary, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, evidence_type, summary, created_by, created_at FROM evidence_summaries WHERE order_id = ? ORDER BY created_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var evidences []model.EvidenceSummary
	for rows.Next() {
		var e model.EvidenceSummary
		if err := rows.Scan(&e.ID, &e.OrderID, &e.EvidenceType, &e.Summary, &e.CreatedBy, &e.CreatedAt); err != nil {
			return nil, err
		}
		evidences = append(evidences, e)
	}
	return evidences, nil
}

func (r *OrderRepo) CreateEvidenceSummary(evidence *model.EvidenceSummary) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO evidence_summaries (order_id, evidence_type, summary, created_by, created_at) VALUES (?, ?, ?, ?, ?)",
		evidence.OrderID, evidence.EvidenceType, evidence.Summary, evidence.CreatedBy, evidence.CreatedAt,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetAttachments(orderID int64) ([]model.Attachment, error) {
	rows, err := r.db.Query(
		"SELECT id, order_id, evidence_id, file_name, file_path, file_type, uploaded_by, uploaded_at FROM attachments WHERE order_id = ? ORDER BY uploaded_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var attachments []model.Attachment
	for rows.Next() {
		var a model.Attachment
		if err := rows.Scan(&a.ID, &a.OrderID, &a.EvidenceID, &a.FileName, &a.FilePath, &a.FileType, &a.UploadedBy, &a.UploadedAt); err != nil {
			return nil, err
		}
		attachments = append(attachments, a)
	}
	return attachments, nil
}

func (r *OrderRepo) CreateAttachment(attachment *model.Attachment) (int64, error) {
	res, err := r.db.Exec(
		"INSERT INTO attachments (order_id, evidence_id, file_name, file_path, file_type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		attachment.OrderID, attachment.EvidenceID, attachment.FileName, attachment.FilePath, attachment.FileType, attachment.UploadedBy, attachment.UploadedAt,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *OrderRepo) GetOrderCountByDatePrefix(prefix string) (int64, error) {
	var count int64
	err := r.db.QueryRow(
		"SELECT COUNT(*) FROM purchase_orders WHERE order_no LIKE ?",
		prefix+"%",
	).Scan(&count)
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *OrderRepo) GetStatusCounts() (map[string]int64, error) {
	rows, err := r.db.Query(
		"SELECT status, COUNT(*) as cnt FROM purchase_orders GROUP BY status",
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	counts := make(map[string]int64)
	for rows.Next() {
		var status string
		var cnt int64
		if err := rows.Scan(&status, &cnt); err != nil {
			return nil, err
		}
		counts[status] = cnt
	}
	return counts, nil
}

func (r *OrderRepo) GetTotalAmount() (float64, error) {
	var total float64
	err := r.db.QueryRow("SELECT COALESCE(SUM(amount), 0) FROM purchase_orders").Scan(&total)
	if err != nil {
		return 0, err
	}
	return total, nil
}

func (r *OrderRepo) GetRecentOrders(limit int) ([]model.PurchaseOrder, error) {
	rows, err := r.db.Query(
		"SELECT id, order_no, supplier_name, amount, status, created_by, is_demo, created_at, updated_at FROM purchase_orders ORDER BY created_at DESC LIMIT ?",
		limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var orders []model.PurchaseOrder
	for rows.Next() {
		var o model.PurchaseOrder
		var isDemoInt int
		if err := rows.Scan(&o.ID, &o.OrderNo, &o.SupplierName, &o.Amount, &o.Status, &o.CreatedBy, &isDemoInt, &o.CreatedAt, &o.UpdatedAt); err != nil {
			return nil, err
		}
		o.IsDemo = isDemoInt == 1
		orders = append(orders, o)
	}
	return orders, nil
}

func (r *OrderRepo) GetTotalOrderCount() (int64, error) {
	var count int64
	err := r.db.QueryRow("SELECT COUNT(*) FROM purchase_orders").Scan(&count)
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *OrderRepo) ListOrdersByCreator(createdBy int64, query model.OrderListQuery) ([]model.PurchaseOrder, int64, error) {
	var conditions []string
	var args []interface{}

	conditions = append(conditions, "po.created_by = ?")
	args = append(args, createdBy)

	if query.Status != "" {
		conditions = append(conditions, "po.status = ?")
		args = append(args, query.Status)
	}
	supplier := query.Supplier
	if supplier == "" {
		supplier = query.SupplierName
	}
	if supplier != "" {
		conditions = append(conditions, "po.supplier_name LIKE ?")
		args = append(args, "%"+supplier+"%")
	}
	dateFrom := query.DateFrom
	if dateFrom == "" {
		dateFrom = query.StartDate
	}
	if dateFrom != "" {
		conditions = append(conditions, "po.created_at >= ?")
		args = append(args, dateFrom+" 00:00:00")
	}
	dateTo := query.DateTo
	if dateTo == "" {
		dateTo = query.EndDate
	}
	if dateTo != "" {
		conditions = append(conditions, "po.created_at <= ?")
		args = append(args, dateTo+" 23:59:59")
	}
	if query.FailureType != "" {
		conditions = append(conditions, "EXISTS (SELECT 1 FROM failure_records fr WHERE fr.order_id = po.id AND fr.failure_type = ?)")
		args = append(args, query.FailureType)
	}

	whereClause := "WHERE " + strings.Join(conditions, " AND ")

	var total int64
	countSQL := fmt.Sprintf("SELECT COUNT(*) FROM purchase_orders po %s", whereClause)
	err := r.db.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	if query.Page < 1 {
		query.Page = 1
	}
	if query.PageSize < 1 {
		query.PageSize = 10
	}
	offset := (query.Page - 1) * query.PageSize

	listSQL := fmt.Sprintf(
		"SELECT po.id, po.order_no, po.supplier_name, po.amount, po.status, po.created_by, po.is_demo, po.created_at, po.updated_at, u.display_name, fr.failure_type, fr.description FROM purchase_orders po LEFT JOIN users u ON po.created_by = u.id LEFT JOIN failure_records fr ON fr.id = (SELECT id FROM failure_records WHERE order_id = po.id ORDER BY occurred_at DESC, id DESC LIMIT 1) %s ORDER BY po.created_at DESC LIMIT ? OFFSET ?",
		whereClause,
	)
	listArgs := append(args, query.PageSize, offset)

	rows, err := r.db.Query(listSQL, listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	statusMap := map[string]string{
		"pending_verify": "待核验",
		"verify_failed":  "核验失败",
		"verify_passed":  "核验完成",
		"reviewed":       "已复核",
		"archived":       "已归档",
		"rejected":       "已退回",
	}

	var orders []model.PurchaseOrder
	for rows.Next() {
		var o model.PurchaseOrder
		var createdByName sql.NullString
		var isDemoInt int
		var failureType sql.NullString
		var failureSummary sql.NullString
		if err := rows.Scan(&o.ID, &o.OrderNo, &o.SupplierName, &o.Amount, &o.Status, &o.CreatedBy, &isDemoInt, &o.CreatedAt, &o.UpdatedAt, &createdByName, &failureType, &failureSummary); err != nil {
			return nil, 0, err
		}
		if createdByName.Valid {
			o.CreatedByName = createdByName.String
		}
		if failureType.Valid {
			o.FailureType = failureType.String
		}
		if failureSummary.Valid {
			o.FailureSummary = failureSummary.String
		}
		o.IsDemo = isDemoInt == 1
		o.StatusLabel = statusMap[o.Status]
		orders = append(orders, o)
	}
	return orders, total, nil
}

func (r *OrderRepo) GetOrderDetail(orderID int64) (*model.OrderDetailResponse, error) {
	order, err := r.GetOrderByID(orderID)
	if err != nil {
		return nil, err
	}
	if order == nil {
		return nil, nil
	}

	statusMap := map[string]string{
		"pending_verify": "待核验",
		"verify_failed":  "核验失败",
		"verify_passed":  "核验完成",
		"reviewed":       "已复核",
		"archived":       "已归档",
		"rejected":       "已退回",
	}
	order.StatusLabel = statusMap[order.Status]

	user, err := r.db.Query("SELECT display_name FROM users WHERE id = ?", order.CreatedBy)
	if err == nil {
		defer user.Close()
		if user.Next() {
			var name sql.NullString
			if err := user.Scan(&name); err == nil && name.Valid {
				order.CreatedByName = name.String
			}
		}
	}

	records, err := r.GetOrderRecordsWithItems(orderID)
	if err != nil {
		return nil, err
	}
	if records == nil {
		records = []model.OrderRecord{}
	}

	traces, err := r.GetOrderTraces(orderID)
	if err != nil {
		return nil, err
	}
	if traces == nil {
		traces = []model.OrderTrace{}
	}

	failures, err := r.GetFailureRecords(orderID)
	if err != nil {
		return nil, err
	}
	if failures == nil {
		failures = []model.FailureRecord{}
	}

	evidences, err := r.GetEvidenceSummariesWithAttachments(orderID)
	if err != nil {
		return nil, err
	}
	if evidences == nil {
		evidences = []model.EvidenceSummary{}
	}

	attachments, err := r.GetAttachments(orderID)
	if err != nil {
		return nil, err
	}
	if attachments == nil {
		attachments = []model.Attachment{}
	}

	return &model.OrderDetailResponse{
		Order:       *order,
		Records:     records,
		Traces:      traces,
		Failures:    failures,
		Evidences:   evidences,
		Attachments: attachments,
	}, nil
}

func (r *OrderRepo) GetOrderRecordsWithItems(orderID int64) ([]model.OrderRecord, error) {
	rows, err := r.db.Query(
		"SELECT rec.id, rec.order_id, rec.record_type, rec.source, rec.submitted_by, rec.submitted_at, rec.content, u.display_name FROM order_records rec LEFT JOIN users u ON rec.submitted_by = u.id WHERE rec.order_id = ? ORDER BY rec.submitted_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []model.OrderRecord
	for rows.Next() {
		var rec model.OrderRecord
		var submittedByName sql.NullString
		if err := rows.Scan(&rec.ID, &rec.OrderID, &rec.RecordType, &rec.Source, &rec.SubmittedBy, &rec.SubmittedAt, &rec.Content, &submittedByName); err != nil {
			return nil, err
		}
		if submittedByName.Valid {
			rec.SubmittedByName = submittedByName.String
		}
		rec.Items = []model.OrderItem{}
		records = append(records, rec)
	}

	for i := range records {
		itemRows, err := r.db.Query(
			"SELECT id, order_id, record_id, product_name, quantity, unit, unit_price FROM order_items WHERE order_id = ? AND record_id = ? ORDER BY id ASC",
			orderID, records[i].ID,
		)
		if err != nil {
			return nil, err
		}
		for itemRows.Next() {
			var item model.OrderItem
			if err := itemRows.Scan(&item.ID, &item.OrderID, &item.RecordID, &item.ProductName, &item.Quantity, &item.Unit, &item.UnitPrice); err != nil {
				itemRows.Close()
				return nil, err
			}
			records[i].Items = append(records[i].Items, item)
		}
		itemRows.Close()
	}

	return records, nil
}

func (r *OrderRepo) ListDemoOrders() ([]model.DemoExampleResponse, error) {
	rows, err := r.db.Query(`
		SELECT po.id, po.order_no, po.supplier_name, po.amount, po.status, fr.failure_type, fr.description, po.is_demo
		FROM purchase_orders po
		INNER JOIN failure_records fr ON fr.order_id = po.id
		WHERE po.is_demo = 1
		ORDER BY po.id ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var examples []model.DemoExampleResponse
	for rows.Next() {
		var e model.DemoExampleResponse
		var isDemoInt int
		if err := rows.Scan(&e.ID, &e.OrderNo, &e.SupplierName, &e.Amount, &e.Status, &e.FailureType, &e.Description, &isDemoInt); err != nil {
			return nil, err
		}
		e.IsDemo = isDemoInt == 1
		examples = append(examples, e)
	}
	return examples, nil
}

func (r *OrderRepo) GetEvidenceSummariesWithAttachments(orderID int64) ([]model.EvidenceSummary, error) {
	rows, err := r.db.Query(
		"SELECT es.id, es.order_id, es.evidence_type, es.summary, es.created_by, es.created_at, u.display_name FROM evidence_summaries es LEFT JOIN users u ON es.created_by = u.id WHERE es.order_id = ? ORDER BY es.created_at ASC",
		orderID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var evidences []model.EvidenceSummary
	for rows.Next() {
		var e model.EvidenceSummary
		var createdByName sql.NullString
		if err := rows.Scan(&e.ID, &e.OrderID, &e.EvidenceType, &e.Summary, &e.CreatedBy, &e.CreatedAt, &createdByName); err != nil {
			return nil, err
		}
		if createdByName.Valid {
			e.CreatedByName = createdByName.String
		}
		e.AttachmentIDs = []int64{}
		evidences = append(evidences, e)
	}

	for i := range evidences {
		attRows, err := r.db.Query(
			"SELECT id FROM attachments WHERE order_id = ? AND evidence_id = ? ORDER BY id ASC",
			orderID, evidences[i].ID,
		)
		if err != nil {
			return nil, err
		}
		for attRows.Next() {
			var attID int64
			if err := attRows.Scan(&attID); err != nil {
				attRows.Close()
				return nil, err
			}
			evidences[i].AttachmentIDs = append(evidences[i].AttachmentIDs, attID)
		}
		attRows.Close()
	}

	return evidences, nil
}
