package db

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"travel-agency-system/internal/models"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_fk=1&_journal_mode=WAL")
	if err != nil {
		return err
	}

	DB.SetMaxOpenConns(1)

	if err = createTables(); err != nil {
		return err
	}

	return nil
}

func createTables() error {
	sql := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		role TEXT NOT NULL,
		real_name TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS route_quotations (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		route_name TEXT NOT NULL,
		departure_date TEXT,
		return_date TEXT,
		adult_price REAL DEFAULT 0,
		child_price REAL DEFAULT 0,
		adult_count INTEGER DEFAULT 0,
		child_count INTEGER DEFAULT 0,
		total_amount REAL DEFAULT 0,
		quotation_desc TEXT,
		evidence_urls TEXT,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_by TEXT NOT NULL,
		verification_status TEXT DEFAULT '待核验',
		verification_remark TEXT
	);

	CREATE TABLE IF NOT EXISTS enrollment_confirms (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL UNIQUE,
		customer_name TEXT,
		customer_phone TEXT,
		id_card_list TEXT,
		payment_status TEXT,
		payment_amount REAL DEFAULT 0,
		sign_evidence_urls TEXT,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_by TEXT,
		verification_status TEXT DEFAULT '待核验',
		verification_remark TEXT
	);

	CREATE TABLE IF NOT EXISTS departure_reviews (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL UNIQUE,
		guide_name TEXT,
		guide_phone TEXT,
		vehicle_plate TEXT,
		driver_name TEXT,
		departure_time TEXT,
		checklist_items TEXT,
		evidence_urls TEXT,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_by TEXT,
		verification_status TEXT DEFAULT '待核验',
		verification_remark TEXT
	);

	CREATE TABLE IF NOT EXISTS travel_orders (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		route_quotation_id TEXT,
		status TEXT NOT NULL DEFAULT '待派发',
		current_stage TEXT NOT NULL DEFAULT '线路报价',
		exception_reason TEXT,
		close_reason TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_by TEXT NOT NULL,
		assigned_to TEXT,
		reviewed_by TEXT,
		FOREIGN KEY (route_quotation_id) REFERENCES route_quotations(id)
	);

	CREATE TABLE IF NOT EXISTS order_records (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		record_type TEXT NOT NULL,
		stage TEXT NOT NULL,
		content TEXT,
		source TEXT,
		submitted_by TEXT,
		submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		evidence_urls TEXT,
		fail_reason TEXT
	);

	CREATE INDEX IF NOT EXISTS idx_travel_orders_status ON travel_orders(status);
	CREATE INDEX IF NOT EXISTS idx_travel_orders_stage ON travel_orders(current_stage);
	CREATE INDEX IF NOT EXISTS idx_travel_orders_created_by ON travel_orders(created_by);
	CREATE INDEX IF NOT EXISTS idx_travel_orders_assigned_to ON travel_orders(assigned_to);
	CREATE INDEX IF NOT EXISTS idx_order_records_order_id ON order_records(order_id);
	CREATE INDEX IF NOT EXISTS idx_route_quotations_route_name ON route_quotations(route_name);
	`
	_, err := DB.Exec(sql)
	return err
}

func toJSON(v interface{}) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func fromJSON(s string, v interface{}) error {
	if s == "" {
		return nil
	}
	return json.Unmarshal([]byte(s), v)
}

func GetUsers() ([]models.User, error) {
	rows, err := DB.Query("SELECT id, username, role, real_name FROM users ORDER BY username")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Role, &u.RealName); err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, nil
}

func GetUserByUsername(username string) (*models.User, string, error) {
	var u models.User
	var password string
	err := DB.QueryRow("SELECT id, username, password, role, real_name FROM users WHERE username = ?", username).
		Scan(&u.ID, &u.Username, &password, &u.Role, &u.RealName)
	if err == sql.ErrNoRows {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	return &u, password, nil
}

func GetUserByID(id string) (*models.User, error) {
	var u models.User
	err := DB.QueryRow("SELECT id, username, role, real_name FROM users WHERE id = ?", id).
		Scan(&u.ID, &u.Username, &u.Role, &u.RealName)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return &u, err
}

func ListOrders(status, currentStage, routeName, createdBy, assignedTo string) ([]models.TravelOrder, error) {
	query := `SELECT o.id, o.order_no, o.route_quotation_id, o.status, o.current_stage, 
			  o.exception_reason, o.close_reason, o.created_at, o.updated_at, 
			  o.created_by, o.assigned_to, o.reviewed_by,
			  rq.id, rq.route_name, rq.departure_date, rq.return_date, rq.total_amount,
			  rq.verification_status,
			  ec.verification_status,
			  dr.verification_status
			  FROM travel_orders o
			  LEFT JOIN route_quotations rq ON o.route_quotation_id = rq.id
			  LEFT JOIN enrollment_confirms ec ON o.id = ec.order_id
			  LEFT JOIN departure_reviews dr ON o.id = dr.order_id
			  WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if status != "" {
		query += fmt.Sprintf(" AND o.status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}
	if currentStage != "" {
		query += fmt.Sprintf(" AND o.current_stage = $%d", argIdx)
		args = append(args, currentStage)
		argIdx++
	}
	if routeName != "" {
		query += fmt.Sprintf(" AND rq.route_name LIKE $%d", argIdx)
		args = append(args, "%"+routeName+"%")
		argIdx++
	}
	if createdBy != "" {
		query += fmt.Sprintf(" AND o.created_by = $%d", argIdx)
		args = append(args, createdBy)
		argIdx++
	}
	if assignedTo != "" {
		query += fmt.Sprintf(" AND o.assigned_to = $%d", argIdx)
		args = append(args, assignedTo)
		argIdx++
	}
	query += " ORDER BY o.created_at DESC"

	rows, err := DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var orders []models.TravelOrder
	for rows.Next() {
		var o models.TravelOrder
		var createdAt, updatedAt string
		var rqID, rqName, rqDep, rqRet string
		var rqTotal float64
		var rqVerify, ecVerify, drVerify sql.NullString
		if err := rows.Scan(&o.ID, &o.OrderNo, &o.RouteQuotationID, &o.Status, &o.CurrentStage,
			&o.ExceptionReason, &o.CloseReason, &createdAt, &updatedAt,
			&o.CreatedBy, &o.AssignedTo, &o.ReviewedBy,
			&rqID, &rqName, &rqDep, &rqRet, &rqTotal,
			&rqVerify, &ecVerify, &drVerify); err != nil {
			return nil, err
		}
		o.CreatedAt = parseTime(createdAt)
		o.UpdatedAt = parseTime(updatedAt)
		if rqID != "" {
			o.RouteQuotation = &models.RouteQuotation{
				ID:                 rqID,
				RouteName:          rqName,
				DepartureDate:      rqDep,
				ReturnDate:         rqRet,
				TotalAmount:        rqTotal,
				VerificationStatus: models.VerificationStatus(rqVerify.String),
			}
			_ = o.RouteQuotation
		}
		if ecVerify.Valid && ecVerify.String != "" {
			if o.EnrollmentConfirm == nil {
				o.EnrollmentConfirm = &models.EnrollmentConfirm{}
			}
			o.EnrollmentConfirm.VerificationStatus = models.VerificationStatus(ecVerify.String)
		}
		if drVerify.Valid && drVerify.String != "" {
			if o.DepartureReview == nil {
				o.DepartureReview = &models.DepartureReview{}
			}
			o.DepartureReview.VerificationStatus = models.VerificationStatus(drVerify.String)
		}
		orders = append(orders, o)
	}
	return orders, nil
}

func GetOrder(id string) (*models.TravelOrder, error) {
	var o models.TravelOrder
	var createdAt, updatedAt string
	err := DB.QueryRow(`SELECT id, order_no, route_quotation_id, status, current_stage,
		exception_reason, close_reason, created_at, updated_at, created_by, assigned_to, reviewed_by
		FROM travel_orders WHERE id = ?`, id).Scan(
		&o.ID, &o.OrderNo, &o.RouteQuotationID, &o.Status, &o.CurrentStage,
		&o.ExceptionReason, &o.CloseReason, &createdAt, &updatedAt,
		&o.CreatedBy, &o.AssignedTo, &o.ReviewedBy)
	if err != nil {
		return nil, err
	}
	o.CreatedAt = parseTime(createdAt)
	o.UpdatedAt = parseTime(updatedAt)

	rq, err := getRouteQuotationByID(o.RouteQuotationID)
	if err != nil {
		return nil, err
	}
	o.RouteQuotation = rq

	ec, err := getEnrollmentConfirm(o.ID)
	if err != nil {
		return nil, err
	}
	o.EnrollmentConfirm = ec

	dr, err := getDepartureReview(o.ID)
	if err != nil {
		return nil, err
	}
	o.DepartureReview = dr

	return &o, nil
}

func getRouteQuotationByID(id string) (*models.RouteQuotation, error) {
	if id == "" {
		return nil, nil
	}
	var rq models.RouteQuotation
	var evidenceURLs, createdAt string
	err := DB.QueryRow(`SELECT id, order_id, route_name, departure_date, return_date,
		adult_price, child_price, adult_count, child_count, total_amount,
		quotation_desc, evidence_urls, remark, created_at, created_by,
		verification_status, verification_remark
		FROM route_quotations WHERE id = ?`, id).Scan(
		&rq.ID, &rq.OrderID, &rq.RouteName, &rq.DepartureDate, &rq.ReturnDate,
		&rq.AdultPrice, &rq.ChildPrice, &rq.AdultCount, &rq.ChildCount, &rq.TotalAmount,
		&rq.QuotationDesc, &evidenceURLs, &rq.Remark, &createdAt, &rq.CreatedBy,
		&rq.VerificationStatus, &rq.VerificationRemark)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	_ = fromJSON(evidenceURLs, &rq.EvidenceURLs)
	rq.CreatedAt = parseTime(createdAt)
	return &rq, nil
}

func getEnrollmentConfirm(orderID string) (*models.EnrollmentConfirm, error) {
	var ec models.EnrollmentConfirm
	var idCardList, signEvidenceURLs, createdAt string
	err := DB.QueryRow(`SELECT id, order_id, customer_name, customer_phone, id_card_list,
		payment_status, payment_amount, sign_evidence_urls, remark, created_at, created_by,
		verification_status, verification_remark
		FROM enrollment_confirms WHERE order_id = ?`, orderID).Scan(
		&ec.ID, &ec.OrderID, &ec.CustomerName, &ec.CustomerPhone, &idCardList,
		&ec.PaymentStatus, &ec.PaymentAmount, &signEvidenceURLs, &ec.Remark, &createdAt, &ec.CreatedBy,
		&ec.VerificationStatus, &ec.VerificationRemark)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	_ = fromJSON(idCardList, &ec.IDCardList)
	_ = fromJSON(signEvidenceURLs, &ec.SignEvidenceURLs)
	ec.CreatedAt = parseTime(createdAt)
	return &ec, nil
}

func getDepartureReview(orderID string) (*models.DepartureReview, error) {
	var dr models.DepartureReview
	var checklistItems, evidenceURLs, createdAt string
	err := DB.QueryRow(`SELECT id, order_id, guide_name, guide_phone, vehicle_plate,
		driver_name, departure_time, checklist_items, evidence_urls, remark, created_at, created_by,
		verification_status, verification_remark
		FROM departure_reviews WHERE order_id = ?`, orderID).Scan(
		&dr.ID, &dr.OrderID, &dr.GuideName, &dr.GuidePhone, &dr.VehiclePlate,
		&dr.DriverName, &dr.DepartureTime, &checklistItems, &evidenceURLs, &dr.Remark, &createdAt, &dr.CreatedBy,
		&dr.VerificationStatus, &dr.VerificationRemark)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	_ = fromJSON(checklistItems, &dr.ChecklistItems)
	_ = fromJSON(evidenceURLs, &dr.EvidenceURLs)
	dr.CreatedAt = parseTime(createdAt)
	return &dr, nil
}

func ListOrderRecords(orderID string) ([]models.OrderRecord, error) {
	rows, err := DB.Query(`SELECT id, order_id, record_type, stage, content, source,
		submitted_by, submitted_at, evidence_urls, fail_reason
		FROM order_records WHERE order_id = ? ORDER BY submitted_at DESC`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []models.OrderRecord
	for rows.Next() {
		var r models.OrderRecord
		var evidenceURLs, submittedAt string
		if err := rows.Scan(&r.ID, &r.OrderID, &r.RecordType, &r.Stage, &r.Content, &r.Source,
			&r.SubmittedBy, &submittedAt, &evidenceURLs, &r.FailReason); err != nil {
			return nil, err
		}
		_ = fromJSON(evidenceURLs, &r.EvidenceURLs)
		r.SubmittedAt = parseTime(submittedAt)
		records = append(records, r)
	}
	return records, nil
}

func InsertUser(id, username, password string, role models.Role, realName string) error {
	_, err := DB.Exec(`INSERT INTO users (id, username, password, role, real_name) VALUES (?, ?, ?, ?, ?)`,
		id, username, password, role, realName)
	return err
}

func formatTime(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05Z")
}

func parseTime(s string) time.Time {
	if s == "" {
		return time.Time{}
	}
	formats := []string{
		"2006-01-02T15:04:05Z",
		"2006-01-02T15:04:05.000Z",
		"2006-01-02 15:04:05",
		"2006-01-02 15:04:05-07:00",
		"2006-01-02T15:04:05-07:00",
		time.RFC3339,
		time.RFC3339Nano,
	}
	for _, f := range formats {
		t, err := time.Parse(f, s)
		if err == nil {
			return t
		}
	}
	return time.Time{}
}

func InsertRouteQuotation(rq *models.RouteQuotation) error {
	createdAt := formatTime(rq.CreatedAt)
	_, err := DB.Exec(`INSERT INTO route_quotations (id, order_id, route_name, departure_date, return_date,
		adult_price, child_price, adult_count, child_count, total_amount,
		quotation_desc, evidence_urls, remark, created_at, created_by, verification_status, verification_remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		rq.ID, rq.OrderID, rq.RouteName, rq.DepartureDate, rq.ReturnDate,
		rq.AdultPrice, rq.ChildPrice, rq.AdultCount, rq.ChildCount, rq.TotalAmount,
		rq.QuotationDesc, toJSON(rq.EvidenceURLs), rq.Remark, createdAt, rq.CreatedBy,
		rq.VerificationStatus, rq.VerificationRemark)
	return err
}

func UpdateRouteQuotation(rq *models.RouteQuotation) error {
	_, err := DB.Exec(`UPDATE route_quotations SET route_name=?, departure_date=?, return_date=?,
		adult_price=?, child_price=?, adult_count=?, child_count=?, total_amount=?,
		quotation_desc=?, evidence_urls=?, remark=?, verification_status=?, verification_remark=?
		WHERE id=?`,
		rq.RouteName, rq.DepartureDate, rq.ReturnDate,
		rq.AdultPrice, rq.ChildPrice, rq.AdultCount, rq.ChildCount, rq.TotalAmount,
		rq.QuotationDesc, toJSON(rq.EvidenceURLs), rq.Remark,
		rq.VerificationStatus, rq.VerificationRemark, rq.ID)
	return err
}

func InsertEnrollmentConfirm(ec *models.EnrollmentConfirm) error {
	createdAt := formatTime(ec.CreatedAt)
	_, err := DB.Exec(`INSERT INTO enrollment_confirms (id, order_id, customer_name, customer_phone, id_card_list,
		payment_status, payment_amount, sign_evidence_urls, remark, created_at, created_by, verification_status, verification_remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		ec.ID, ec.OrderID, ec.CustomerName, ec.CustomerPhone, toJSON(ec.IDCardList),
		ec.PaymentStatus, ec.PaymentAmount, toJSON(ec.SignEvidenceURLs), ec.Remark, createdAt, ec.CreatedBy,
		ec.VerificationStatus, ec.VerificationRemark)
	return err
}

func UpdateEnrollmentConfirm(ec *models.EnrollmentConfirm) error {
	_, err := DB.Exec(`UPDATE enrollment_confirms SET customer_name=?, customer_phone=?, id_card_list=?,
		payment_status=?, payment_amount=?, sign_evidence_urls=?, remark=?,
		verification_status=?, verification_remark=? WHERE id=?`,
		ec.CustomerName, ec.CustomerPhone, toJSON(ec.IDCardList),
		ec.PaymentStatus, ec.PaymentAmount, toJSON(ec.SignEvidenceURLs), ec.Remark,
		ec.VerificationStatus, ec.VerificationRemark, ec.ID)
	return err
}

func InsertDepartureReview(dr *models.DepartureReview) error {
	createdAt := formatTime(dr.CreatedAt)
	_, err := DB.Exec(`INSERT INTO departure_reviews (id, order_id, guide_name, guide_phone, vehicle_plate,
		driver_name, departure_time, checklist_items, evidence_urls, remark, created_at, created_by, verification_status, verification_remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		dr.ID, dr.OrderID, dr.GuideName, dr.GuidePhone, dr.VehiclePlate,
		dr.DriverName, dr.DepartureTime, toJSON(dr.ChecklistItems), toJSON(dr.EvidenceURLs), dr.Remark, createdAt, dr.CreatedBy,
		dr.VerificationStatus, dr.VerificationRemark)
	return err
}

func UpdateDepartureReview(dr *models.DepartureReview) error {
	_, err := DB.Exec(`UPDATE departure_reviews SET guide_name=?, guide_phone=?, vehicle_plate=?,
		driver_name=?, departure_time=?, checklist_items=?, evidence_urls=?, remark=?,
		verification_status=?, verification_remark=? WHERE id=?`,
		dr.GuideName, dr.GuidePhone, dr.VehiclePlate,
		dr.DriverName, dr.DepartureTime, toJSON(dr.ChecklistItems), toJSON(dr.EvidenceURLs), dr.Remark,
		dr.VerificationStatus, dr.VerificationRemark, dr.ID)
	return err
}

func InsertTravelOrder(o *models.TravelOrder) error {
	createdAt := formatTime(o.CreatedAt)
	updatedAt := formatTime(o.UpdatedAt)
	_, err := DB.Exec(`INSERT INTO travel_orders (id, order_no, route_quotation_id, status, current_stage,
		exception_reason, close_reason, created_at, updated_at, created_by, assigned_to, reviewed_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		o.ID, o.OrderNo, o.RouteQuotationID, o.Status, o.CurrentStage,
		o.ExceptionReason, o.CloseReason, createdAt, updatedAt, o.CreatedBy, o.AssignedTo, o.ReviewedBy)
	return err
}

func UpdateTravelOrder(o *models.TravelOrder) error {
	o.UpdatedAt = time.Now()
	updatedAt := formatTime(o.UpdatedAt)
	_, err := DB.Exec(`UPDATE travel_orders SET status=?, current_stage=?, exception_reason=?, close_reason=?,
		updated_at=?, assigned_to=?, reviewed_by=? WHERE id=?`,
		o.Status, o.CurrentStage, o.ExceptionReason, o.CloseReason,
		updatedAt, o.AssignedTo, o.ReviewedBy, o.ID)
	return err
}

func InsertOrderRecord(r *models.OrderRecord) error {
	if r.SubmittedAt.IsZero() {
		r.SubmittedAt = time.Now()
	}
	submittedAt := formatTime(r.SubmittedAt)
	_, err := DB.Exec(`INSERT INTO order_records (id, order_id, record_type, stage, content, source,
		submitted_by, submitted_at, evidence_urls, fail_reason)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		r.ID, r.OrderID, r.RecordType, r.Stage, r.Content, r.Source,
		r.SubmittedBy, submittedAt, toJSON(r.EvidenceURLs), r.FailReason)
	return err
}

func SeedDemoData() error {
	count := 0
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		log.Println("数据已存在，跳过seed")
		return nil
	}

	log.Println("开始填充演示数据...")

	uuid1 := "u-001"
	uuid2 := "u-002"
	uuid3 := "u-003"
	uuid4 := "u-004"

	_ = InsertUser(uuid1, "jizhang", "123456", models.RolePlanner, "张计调")
	_ = InsertUser(uuid2, "daoli", "123456", models.RoleGuideChief, "李导游主管")
	_ = InsertUser(uuid3, "wangyun", "123456", models.RoleOperator, "王运营负责人")
	_ = InsertUser(uuid4, "admin", "123456", models.RoleOperator, "超级管理员")

	demoOrders := []struct {
		orderNo    string
		routeName  string
		status     models.OrderStatus
		stage      models.Stage
		createdBy  string
		assignedTo string
	}{
		{"TO202606001", "云南昆大丽6日5晚经典游", models.StatusPending, models.StageQuotation, uuid1, uuid2},
		{"TO202606002", "桂林山水甲天下4日游", models.StatusProcessing, models.StageEnrollment, uuid1, uuid2},
		{"TO202606003", "三亚亲子5日纯玩游", models.StatusProcessing, models.StageDeparture, uuid1, uuid2},
		{"TO202606004", "北京故宫长城5日深度游", models.StatusClosed, models.StageDeparture, uuid1, uuid2},
	}

	for i, d := range demoOrders {
		orderID := fmt.Sprintf("o-%03d", i+1)
		rqID := fmt.Sprintf("rq-%03d", i+1)

		rq := &models.RouteQuotation{
			ID:                 rqID,
			OrderID:            orderID,
			RouteName:          d.routeName,
			DepartureDate:      fmt.Sprintf("2026-07-%02d", 10+i),
			ReturnDate:         fmt.Sprintf("2026-07-%02d", 15+i),
			AdultPrice:         2980.0 + float64(i)*500,
			ChildPrice:         1680.0 + float64(i)*300,
			AdultCount:         4 + i,
			ChildCount:         i,
			TotalAmount:        0,
			QuotationDesc:      fmt.Sprintf("%s，全程含酒店、门票、餐费", d.routeName),
			EvidenceURLs:       []string{fmt.Sprintf("/evidence/quotation-%d.pdf", i+1)},
			Remark:             "VIP客户，需要高标准接待",
			CreatedAt:          time.Now().AddDate(0, 0, -5+i),
			CreatedBy:          d.createdBy,
			VerificationStatus: models.VerificationPending,
		}
		rq.TotalAmount = float64(rq.AdultCount)*rq.AdultPrice + float64(rq.ChildCount)*rq.ChildPrice
		if i >= 2 {
			rq.VerificationStatus = models.VerificationPassed
			rq.VerificationRemark = "线路报价合理，客户已确认"
		}
		if i == 3 {
			rq.VerificationStatus = models.VerificationPassed
			rq.VerificationRemark = "报价审核通过，无异议"
		}
		_ = InsertRouteQuotation(rq)

		rec := &models.OrderRecord{
			ID:          fmt.Sprintf("rec-rq-%03d", i+1),
			OrderID:     orderID,
			RecordType:  models.RecordOriginal,
			Stage:       models.StageQuotation,
			Content:     fmt.Sprintf("创建线路报价：%s，总价%.2f元", d.routeName, rq.TotalAmount),
			Source:      "系统新建",
			SubmittedBy: d.createdBy,
			SubmittedAt: rq.CreatedAt,
			EvidenceURLs: rq.EvidenceURLs,
		}
		_ = InsertOrderRecord(rec)

		o := &models.TravelOrder{
			ID:              orderID,
			OrderNo:         d.orderNo,
			RouteQuotationID: rqID,
			Status:          d.status,
			CurrentStage:    d.stage,
			CreatedAt:       rq.CreatedAt,
			UpdatedAt:       time.Now(),
			CreatedBy:       d.createdBy,
			AssignedTo:      d.assignedTo,
			ReviewedBy:      "",
		}
		if i == 3 {
			o.CloseReason = "客户已顺利出团，行程圆满结束"
			o.ReviewedBy = uuid3
		}
		if i == 2 {
			o.ExceptionReason = "出发前客户证件信息不符，需紧急补正后重新提交"
		}
		_ = InsertTravelOrder(o)

		if i == 2 {
			excRec := &models.OrderRecord{
				ID:          fmt.Sprintf("rec-exc-%03d", i+1),
				OrderID:     orderID,
				RecordType:  models.RecordSupplementary,
				Stage:       models.StageDeparture,
				Content:     "标记异常：出发前客户证件信息不符，需紧急补正后重新提交",
				Source:      "运营负责人异常处理",
				SubmittedBy: uuid3,
				SubmittedAt: rq.CreatedAt.AddDate(0, 0, 5),
				FailReason:  "出发前客户证件信息不符，需紧急补正后重新提交",
			}
			_ = InsertOrderRecord(excRec)
		}

		if i == 1 {
			excFailRec := &models.OrderRecord{
				ID:          fmt.Sprintf("rec-excfail-%03d", i+1),
				OrderID:     orderID,
				RecordType:  models.RecordSupplementary,
				Stage:       models.StageEnrollment,
				Content:     "操作失败：异常说明不能为空或空白",
				Source:      "运营负责人异常处理",
				SubmittedBy: uuid3,
				SubmittedAt: rq.CreatedAt.AddDate(0, 0, 3),
				FailReason:  "异常说明不能为空或空白",
			}
			_ = InsertOrderRecord(excFailRec)
		}

		if i >= 1 {
			ecID := fmt.Sprintf("ec-%03d", i+1)
			ec := &models.EnrollmentConfirm{
				ID:                ecID,
				OrderID:           orderID,
				CustomerName:      fmt.Sprintf("客户%d号", i+1),
				CustomerPhone:     fmt.Sprintf("1380000%04d", 1000+i),
				IDCardList:        []string{"110101199001011234", "110101199205055678"},
				PaymentStatus:     "已支付",
				PaymentAmount:     rq.TotalAmount,
				SignEvidenceURLs:  []string{fmt.Sprintf("/evidence/sign-%d.jpg", i+1)},
				Remark:            "合同已签署，发票已开",
				CreatedAt:         rq.CreatedAt.AddDate(0, 0, 1),
				CreatedBy:         d.createdBy,
				VerificationStatus: models.VerificationPending,
			}
			if i >= 2 {
				ec.VerificationStatus = models.VerificationPassed
				ec.VerificationRemark = "报名资料齐全，款项已到账"
			}
			_ = InsertEnrollmentConfirm(ec)

			rec := &models.OrderRecord{
				ID:          fmt.Sprintf("rec-ec-%03d", i+1),
				OrderID:     orderID,
				RecordType:  models.RecordOriginal,
				Stage:       models.StageEnrollment,
				Content:     fmt.Sprintf("提交报名确认：%s，金额%.2f元", ec.CustomerName, ec.PaymentAmount),
				Source:      "导游主管办理",
				SubmittedBy: d.assignedTo,
				SubmittedAt: ec.CreatedAt,
				EvidenceURLs: ec.SignEvidenceURLs,
			}
			_ = InsertOrderRecord(rec)
		}

		if i >= 2 {
			drID := fmt.Sprintf("dr-%03d", i+1)
			dr := &models.DepartureReview{
				ID:               drID,
				OrderID:          orderID,
				GuideName:        fmt.Sprintf("导游王%d", i+1),
				GuidePhone:       fmt.Sprintf("1390000%04d", 2000+i),
				VehiclePlate:     fmt.Sprintf("京A·%05d", 10000+i),
				DriverName:       fmt.Sprintf("司机刘%d", i+1),
				DepartureTime:    fmt.Sprintf("2026-07-%02d 07:30", 10+i),
				ChecklistItems:   map[string]bool{"保险": true, "车辆检查": true, "名单确认": true, "应急预案": i == 3},
				EvidenceURLs:     []string{fmt.Sprintf("/evidence/departure-%d.jpg", i+1)},
				Remark:           "出发前准备齐全",
				CreatedAt:        rq.CreatedAt.AddDate(0, 0, 4),
				CreatedBy:        d.assignedTo,
				VerificationStatus: models.VerificationPending,
			}
			if i == 3 {
				dr.VerificationStatus = models.VerificationPassed
				dr.VerificationRemark = "出团审核通过，准备充分"
			}
			_ = InsertDepartureReview(dr)

			rec := &models.OrderRecord{
				ID:          fmt.Sprintf("rec-dr-%03d", i+1),
				OrderID:     orderID,
				RecordType:  models.RecordOriginal,
				Stage:       models.StageDeparture,
				Content:     fmt.Sprintf("提交出团审核：导游%s，车牌%s", dr.GuideName, dr.VehiclePlate),
				Source:      "导游主管办理",
				SubmittedBy: d.assignedTo,
				SubmittedAt: dr.CreatedAt,
				EvidenceURLs: dr.EvidenceURLs,
			}
			_ = InsertOrderRecord(rec)
		}
	}

	log.Println("演示数据填充完成！")
	return nil
}
