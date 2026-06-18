package database

import (
	"database/sql"
	"encoding/json"
	"log"
	"os"
	"time"

	"central-kitchen-delivery/internal/models"

	"github.com/google/uuid"
	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on")
	if err != nil {
		return err
	}

	if err = DB.Ping(); err != nil {
		return err
	}

	if err = createTables(); err != nil {
		return err
	}

	return nil
}

func createTables() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		real_name TEXT NOT NULL,
		role TEXT NOT NULL,
		created_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS delivery_orders (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		store_name TEXT NOT NULL,
		delivery_date DATETIME NOT NULL,
		total_amount REAL NOT NULL DEFAULT 0,
		status TEXT NOT NULL,
		responsible_person TEXT NOT NULL,
		priority TEXT NOT NULL,
		deadline DATETIME NOT NULL,
		current_handler TEXT NOT NULL,
		exception_tags TEXT NOT NULL DEFAULT '[]',
		loading_detail TEXT,
		sign_detail TEXT,
		difference_note TEXT,
		result TEXT,
		return_reason TEXT,
		audit_remark TEXT,
		version INTEGER NOT NULL DEFAULT 1,
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		delivery_id TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_type TEXT NOT NULL,
		file_url TEXT NOT NULL,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME NOT NULL,
		category TEXT NOT NULL,
		FOREIGN KEY (delivery_id) REFERENCES delivery_orders(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS audit_trails (
		id TEXT PRIMARY KEY,
		delivery_id TEXT NOT NULL,
		action TEXT NOT NULL,
		old_status TEXT,
		new_status TEXT,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		remark TEXT,
		created_at DATETIME NOT NULL,
		FOREIGN KEY (delivery_id) REFERENCES delivery_orders(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS import_records (
		id TEXT PRIMARY KEY,
		batch_no TEXT UNIQUE NOT NULL,
		imported_at DATETIME NOT NULL,
		imported_by TEXT NOT NULL,
		total_count INTEGER NOT NULL DEFAULT 0,
		success_count INTEGER NOT NULL DEFAULT 0,
		failure_count INTEGER NOT NULL DEFAULT 0,
		retry_count INTEGER NOT NULL DEFAULT 0,
		file_name TEXT
	);

	CREATE TABLE IF NOT EXISTS import_details (
		id TEXT PRIMARY KEY,
		import_record_id TEXT NOT NULL,
		delivery_id TEXT,
		order_no TEXT NOT NULL,
		result_type TEXT NOT NULL,
		success INTEGER NOT NULL DEFAULT 0,
		error_message TEXT,
		row_index INTEGER NOT NULL,
		processed_at DATETIME NOT NULL,
		is_retry INTEGER NOT NULL DEFAULT 0,
		original_detail_id TEXT,
		raw_row_data TEXT,
		FOREIGN KEY (import_record_id) REFERENCES import_records(id) ON DELETE CASCADE
	);
	`
	_, err := DB.Exec(schema)
	return err
}

func SeedData() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		log.Println("Database already seeded, skipping...")
		return nil
	}

	log.Println("Seeding database...")

	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	password, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)

	users := []models.User{
		{ID: uuid.NewString(), Username: "prodmanager", RealName: "张伟", Role: models.RoleProductionManager, CreatedAt: time.Now()},
		{ID: uuid.NewString(), Username: "qualitysup", RealName: "李娜", Role: models.RoleQualitySupervisor, CreatedAt: time.Now()},
		{ID: uuid.NewString(), Username: "scheduler", RealName: "王强", Role: models.RoleSchedulerClerk, CreatedAt: time.Now()},
	}

	for _, u := range users {
		_, err := tx.Exec(
			"INSERT INTO users (id, username, password, real_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
			u.ID, u.Username, string(password), u.RealName, string(u.Role), u.CreatedAt,
		)
		if err != nil {
			return err
		}
	}

	userMap := map[string]string{
		string(models.RoleProductionManager): users[0].RealName,
		string(models.RoleQualitySupervisor): users[1].RealName,
		string(models.RoleSchedulerClerk):    users[2].RealName,
	}

	now := time.Now()
	noException, _ := json.Marshal([]string{})

	deliveryOrders := []models.DeliveryOrder{
		{
			ID: uuid.NewString(), OrderNo: "PS20260619001", StoreName: "朝阳门店",
			DeliveryDate: now.AddDate(0, 0, -1), TotalAmount: 15800.50,
			Status: models.StatusPending, ResponsiblePerson: userMap[string(models.RoleQualitySupervisor)],
			Priority: models.PriorityHigh, Deadline: now.AddDate(0, 0, 1),
			CurrentHandler: userMap[string(models.RoleQualitySupervisor)],
			ExceptionTags: []string{}, Version: 1,
			CreatedAt: now.AddDate(0, 0, -1), UpdatedAt: now.AddDate(0, 0, -1),
			LoadingDetail: "冷链配送车辆：京A·88888，装车时间：06:30，装车人：赵师傅，货箱温度：-18℃",
		},
		{
			ID: uuid.NewString(), OrderNo: "PS20260619002", StoreName: "海淀中关村店",
			DeliveryDate: now.AddDate(0, 0, -2), TotalAmount: 23400.00,
			Status: models.StatusFailed, ResponsiblePerson: userMap[string(models.RoleQualitySupervisor)],
			Priority: models.PriorityMedium, Deadline: now.AddDate(0, 0, -1),
			CurrentHandler: userMap[string(models.RoleProductionManager)],
			ExceptionTags: []string{"数量差异"}, Version: 2,
			CreatedAt: now.AddDate(0, 0, -2), UpdatedAt: now.AddDate(0, 0, -1),
			LoadingDetail: "冷链配送车辆：京B·66666，装车时间：05:45",
			SignDetail: "门店签收人：刘经理，签收时间：09:15",
			DifferenceNote: "鸡翅中少2箱，共20kg，已拍照留证",
			ReturnReason: "缺少签收凭证照片，数量差异未标注原因",
		},
		{
			ID: uuid.NewString(), OrderNo: "PS20260619003", StoreName: "西城金融街店",
			DeliveryDate: now.AddDate(0, 0, -3), TotalAmount: 8900.80,
			Status: models.StatusCompleted, ResponsiblePerson: userMap[string(models.RoleProductionManager)],
			Priority: models.PriorityLow, Deadline: now.AddDate(0, 0, -2),
			CurrentHandler: "",
			ExceptionTags: []string{}, Version: 3,
			CreatedAt: now.AddDate(0, 0, -3), UpdatedAt: now.AddDate(0, 0, -2),
			LoadingDetail: "冷链配送车辆：京C·12345，装车时间：07:00",
			SignDetail: "门店签收人：陈店长，签收时间：10:00，正常签收",
			Result: "核验通过，所有单据齐全，无差异",
			AuditRemark: "生产经理复核通过，归档",
		},
		{
			ID: uuid.NewString(), OrderNo: "PS20260619004", StoreName: "东城王府井店",
			DeliveryDate: now.AddDate(0, 0, -1), TotalAmount: 31200.00,
			Status: models.StatusPending, ResponsiblePerson: userMap[string(models.RoleSchedulerClerk)],
			Priority: models.PriorityHigh, Deadline: now.AddDate(0, 0, 2),
			CurrentHandler: userMap[string(models.RoleSchedulerClerk)],
			ExceptionTags: []string{"签收异常", "温度异常"},
			Version: 1, CreatedAt: now.AddDate(0, 0, -1), UpdatedAt: now.AddDate(0, 0, -1),
			LoadingDetail: "冷链配送车辆：京D·99999，装车时间：06:00，货箱温度显示异常：-5℃",
		},
	}

	deliveryIDMap := make(map[string]string)
	for i, d := range deliveryOrders {
		tags := noException
		if len(d.ExceptionTags) > 0 {
			tags, _ = json.Marshal(d.ExceptionTags)
		}
		_, err := tx.Exec(
			`INSERT INTO delivery_orders (id, order_no, store_name, delivery_date, total_amount, status, 
			responsible_person, priority, deadline, current_handler, exception_tags, loading_detail, 
			sign_detail, difference_note, result, return_reason, audit_remark, version, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			d.ID, d.OrderNo, d.StoreName, d.DeliveryDate, d.TotalAmount, string(d.Status),
			d.ResponsiblePerson, string(d.Priority), d.Deadline, d.CurrentHandler, string(tags),
			d.LoadingDetail, d.SignDetail, d.DifferenceNote, d.Result, d.ReturnReason,
			d.AuditRemark, d.Version, d.CreatedAt, d.UpdatedAt,
		)
		if err != nil {
			return err
		}
		deliveryIDMap[d.OrderNo] = d.ID

		if i == 0 {
			attachments := []models.Attachment{
				{ID: uuid.NewString(), DeliveryID: d.ID, FileName: "装车单扫描件.pdf", FileType: "pdf",
					FileURL: "/uploads/loading-001.pdf", UploadedBy: users[2].RealName, UploadedAt: now, Category: "装车凭证"},
			}
			for _, a := range attachments {
				_, err := tx.Exec(
					`INSERT INTO attachments (id, delivery_id, file_name, file_type, file_url, uploaded_by, uploaded_at, category)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
					a.ID, a.DeliveryID, a.FileName, a.FileType, a.FileURL, a.UploadedBy, a.UploadedAt, a.Category,
				)
				if err != nil {
					return err
				}
			}
			trails := []models.AuditTrail{
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "创建单据", OldStatus: "", NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "排产文员创建配送出库单", CreatedAt: d.CreatedAt},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "上传附件", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "上传附件：装车单扫描件.pdf", CreatedAt: d.CreatedAt.Add(time.Minute * 30)},
			}
			for _, t := range trails {
				_, err := tx.Exec(
					`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					t.ID, t.DeliveryID, t.Action, t.OldStatus, t.NewStatus, t.OperatorID, t.OperatorName,
					string(t.OperatorRole), t.Remark, t.CreatedAt,
				)
				if err != nil {
					return err
				}
			}
		}

		if i == 1 {
			attachments := []models.Attachment{
				{ID: uuid.NewString(), DeliveryID: d.ID, FileName: "装车凭证.jpg", FileType: "jpg",
					FileURL: "/uploads/loading-002.jpg", UploadedBy: users[2].RealName, UploadedAt: d.CreatedAt.Add(time.Hour), Category: "装车凭证"},
			}
			for _, a := range attachments {
				_, err := tx.Exec(
					`INSERT INTO attachments (id, delivery_id, file_name, file_type, file_url, uploaded_by, uploaded_at, category)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
					a.ID, a.DeliveryID, a.FileName, a.FileType, a.FileURL, a.UploadedBy, a.UploadedAt, a.Category,
				)
				if err != nil {
					return err
				}
			}
			trails := []models.AuditTrail{
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "创建单据", OldStatus: "", NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "排产文员创建配送出库单", CreatedAt: d.CreatedAt},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "上传附件", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "上传附件：装车凭证.jpg", CreatedAt: d.CreatedAt.Add(time.Hour)},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "状态变更", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusFailed),
					OperatorID: users[1].ID, OperatorName: users[1].RealName, OperatorRole: users[1].Role,
					Remark: "品控主管核验发现数量差异，缺少签收凭证照片，标记核验失败", CreatedAt: d.UpdatedAt},
			}
			for _, t := range trails {
				_, err := tx.Exec(
					`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					t.ID, t.DeliveryID, t.Action, t.OldStatus, t.NewStatus, t.OperatorID, t.OperatorName,
					string(t.OperatorRole), t.Remark, t.CreatedAt,
				)
				if err != nil {
					return err
				}
			}
		}

		if i == 2 {
			attachments := []models.Attachment{
				{ID: uuid.NewString(), DeliveryID: d.ID, FileName: "签收凭证.pdf", FileType: "pdf",
					FileURL: "/uploads/sign-003.pdf", UploadedBy: users[1].RealName, UploadedAt: d.CreatedAt.Add(2 * time.Hour), Category: "签收凭证"},
				{ID: uuid.NewString(), DeliveryID: d.ID, FileName: "装车单.jpg", FileType: "jpg",
					FileURL: "/uploads/loading-003.jpg", UploadedBy: users[2].RealName, UploadedAt: d.CreatedAt.Add(time.Hour), Category: "装车凭证"},
			}
			for _, a := range attachments {
				_, err := tx.Exec(
					`INSERT INTO attachments (id, delivery_id, file_name, file_type, file_url, uploaded_by, uploaded_at, category)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
					a.ID, a.DeliveryID, a.FileName, a.FileType, a.FileURL, a.UploadedBy, a.UploadedAt, a.Category,
				)
				if err != nil {
					return err
				}
			}
			trails := []models.AuditTrail{
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "创建单据", OldStatus: "", NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "排产文员创建配送出库单", CreatedAt: d.CreatedAt},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "上传附件", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "上传附件：装车单.jpg", CreatedAt: d.CreatedAt.Add(time.Hour)},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "品控核验", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusPending),
					OperatorID: users[1].ID, OperatorName: users[1].RealName, OperatorRole: users[1].Role,
					Remark: "品控主管核验通过，提交生产经理复核", CreatedAt: now.AddDate(0, 0, -2).Add(time.Hour * 2)},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "上传附件", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusPending),
					OperatorID: users[1].ID, OperatorName: users[1].RealName, OperatorRole: users[1].Role,
					Remark: "上传附件：签收凭证.pdf", CreatedAt: now.AddDate(0, 0, -2).Add(time.Hour * 3)},
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "状态变更", OldStatus: string(models.StatusPending), NewStatus: string(models.StatusCompleted),
					OperatorID: users[0].ID, OperatorName: users[0].RealName, OperatorRole: users[0].Role,
					Remark: "生产经理复核通过并归档", CreatedAt: now.AddDate(0, 0, -2)},
			}
			for _, t := range trails {
				_, err := tx.Exec(
					`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					t.ID, t.DeliveryID, t.Action, t.OldStatus, t.NewStatus, t.OperatorID, t.OperatorName,
					string(t.OperatorRole), t.Remark, t.CreatedAt,
				)
				if err != nil {
					return err
				}
			}
		}

		if i == 3 {
			trails := []models.AuditTrail{
				{ID: uuid.NewString(), DeliveryID: d.ID, Action: "创建单据", OldStatus: "", NewStatus: string(models.StatusPending),
					OperatorID: users[2].ID, OperatorName: users[2].RealName, OperatorRole: users[2].Role,
					Remark: "排产文员创建配送出库单，发现温度异常和签收异常标签", CreatedAt: d.CreatedAt},
			}
			for _, t := range trails {
				_, err := tx.Exec(
					`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					t.ID, t.DeliveryID, t.Action, t.OldStatus, t.NewStatus, t.OperatorID, t.OperatorName,
					string(t.OperatorRole), t.Remark, t.CreatedAt,
				)
				if err != nil {
					return err
				}
			}
		}
	}

	batchID := uuid.NewString()
	_, err = tx.Exec(
		`INSERT INTO import_records (id, batch_no, imported_at, imported_by, total_count, success_count, failure_count, retry_count, file_name)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		batchID, "BATCH20260619001", now.AddDate(0, 0, -3), users[2].RealName, 6, 3, 3, 2, "配送出库单_20260616.xlsx",
	)
	if err != nil {
		return err
	}

	var failedDetailID1 string
	var failedDetailID2 string
	var failedDetailID3 string
	importDetails := []struct {
		orderNo    string
		resultType models.ImportResultType
		success    bool
		errMsg     string
		rowIdx     int
		rawRowData string
	}{
		{deliveryOrders[0].OrderNo, models.ImportNew, true, "", 1, `{"orderNo":"PS20260619001","storeName":"朝阳门店","deliveryDate":"2026-06-19","totalAmount":15800,"responsiblePerson":"李娜","priority":"高","deadline":"2026-06-20","currentHandler":"李娜","loadingDetail":"冷链车京A·88888装车06:30","signDetail":"","differenceNote":"","auditRemark":"首次导入"}`},
		{deliveryOrders[1].OrderNo, models.ImportOverwrite, false, "核验失败单据覆盖需补全配送装车和签收信息", 2, `{"orderNo":"PS20260619002","storeName":"海淀中关村店","deliveryDate":"2026-06-19","totalAmount":8900,"responsiblePerson":"王强","priority":"中","deadline":"2026-06-20","currentHandler":"","loadingDetail":"","signDetail":"","differenceNote":"","auditRemark":"尝试覆盖核验失败单据"}`},
		{deliveryOrders[2].OrderNo, models.ImportOverwrite, true, "", 3, `{"orderNo":"PS20260619003","storeName":"西城金融街店","deliveryDate":"2026-06-19","totalAmount":12500,"responsiblePerson":"张伟","priority":"高","deadline":"2026-06-20","currentHandler":"张伟","loadingDetail":"冷链车京C·99999装车06:15","signDetail":"门店签收：刘经理08:00","differenceNote":"","auditRemark":"覆盖更新：补充签收信息"}`},
		{deliveryOrders[3].OrderNo, models.ImportNew, true, "", 4, `{"orderNo":"PS20260619004","storeName":"东城王府井店","deliveryDate":"2026-06-19","totalAmount":23000,"responsiblePerson":"李娜","priority":"高","deadline":"2026-06-20","currentHandler":"李娜","loadingDetail":"冷链车京D·33333装车05:30","signDetail":"","differenceNote":"","auditRemark":"首次导入：大额订单"}`},
		{"PS20260619005", models.ImportConflict, false, "订单号与已归档单据冲突，状态为核验完成不允许覆盖", 5, `{"orderNo":"PS20260619005","storeName":"朝阳门店","deliveryDate":"2026-06-18","totalAmount":18500,"responsiblePerson":"张伟","priority":"高","deadline":"2026-06-19","currentHandler":"","loadingDetail":"冷链车京A·88888装车06:00","signDetail":"","differenceNote":"","auditRemark":"预期冲突测试"}`},
		{"PS20260619006", models.ImportNew, false, "门店名称格式错误", 6, `{"orderNo":"PS20260619006","storeName":"","deliveryDate":"2026-06-19","totalAmount":0,"responsiblePerson":"","priority":"中","deadline":"","currentHandler":"","loadingDetail":"","signDetail":"","differenceNote":"","auditRemark":"空门店名测试"}`},
	}

	for idx, detail := range importDetails {
		var did *string
		if didVal, ok := deliveryIDMap[detail.orderNo]; ok {
			did = &didVal
		}
		detailID := uuid.NewString()
		if idx == 1 {
			failedDetailID3 = detailID
		}
		if idx == 4 {
			failedDetailID1 = detailID
		}
		if idx == 5 {
			failedDetailID2 = detailID
		}
		var rawData *string
		if detail.rawRowData != "" {
			rawData = &detail.rawRowData
		}
		_, err := tx.Exec(
			`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, raw_row_data)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
			detailID, batchID, did, detail.orderNo, string(detail.resultType),
			map[bool]int{true: 1, false: 0}[detail.success], detail.errMsg, detail.rowIdx, now.AddDate(0, 0, -3), rawData,
		)
		if err != nil {
			return err
		}
	}

	retryBatchID := uuid.NewString()
	_, err = tx.Exec(
		`INSERT INTO import_records (id, batch_no, imported_at, imported_by, total_count, success_count, failure_count, retry_count, file_name)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		retryBatchID, "BATCH20260617001_R1", now.AddDate(0, 0, -2), users[2].RealName, 3, 1, 2, 1, "配送出库单_20260616.xlsx (重试)",
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		uuid.NewString(), retryBatchID, nil, "PS20260619005", string(models.ImportConflict),
		0, "仍然冲突：订单已归档", 5, now.AddDate(0, 0, -2), failedDetailID1,
		`{"orderNo":"PS20260619005","storeName":"朝阳门店","deliveryDate":"2026-06-18","totalAmount":18500,"responsiblePerson":"张伟","priority":"高","deadline":"2026-06-19","currentHandler":"","loadingDetail":"冷链车京A·88888装车06:00","signDetail":"","differenceNote":"","auditRemark":"补正后重试：已归档无法覆盖"}`,
	)
	if err != nil {
		return err
	}

	order2ID := deliveryIDMap["PS20260619002"]
	_, err = tx.Exec(
		`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		uuid.NewString(), retryBatchID, order2ID, "PS20260619002", string(models.ImportOverwrite),
		0, "核验失败单据覆盖仍缺少签收信息", 2, now.AddDate(0, 0, -2), failedDetailID3,
		`{"orderNo":"PS20260619002","storeName":"海淀中关村店","deliveryDate":"2026-06-19","totalAmount":8900,"responsiblePerson":"王强","priority":"中","deadline":"2026-06-20","currentHandler":"","loadingDetail":"冷链车京B·66666装车05:45","signDetail":"","differenceNote":"","auditRemark":"第一次重试：补了装车信息但没签收"}`,
	)
	if err != nil {
		return err
	}

	retryOrder6ID := uuid.NewString()
	noException6, _ := json.Marshal([]string{})
	_, err = tx.Exec(
		`INSERT INTO delivery_orders (id, order_no, store_name, delivery_date, total_amount, status, responsible_person, priority, deadline, current_handler, exception_tags, loading_detail, sign_detail, difference_note, audit_remark, version, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		retryOrder6ID, "PS20260619006", "石景山游乐园店", now.AddDate(0, 0, -2), 6800.00,
		string(models.StatusPending), "王强", string(models.PriorityMedium), now.AddDate(0, 0, -1),
		"王强", string(noException6),
		"冷链车京E·55555装车06:00",
		"门店签收：赵主管08:45",
		"补正门店名从空改为石景山游乐园店",
		"重试补正：原门店名空，补正后成功",
		now.AddDate(0, 0, -2), now.AddDate(0, 0, -2),
	)
	if err != nil {
		return err
	}

	retryDetail6ID := uuid.NewString()
	_, err = tx.Exec(
		`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		retryDetail6ID, retryBatchID, retryOrder6ID, "PS20260619006", string(models.ImportNew),
		1, "", 6, now.AddDate(0, 0, -2), failedDetailID2,
		`{"orderNo":"PS20260619006","storeName":"石景山游乐园店","deliveryDate":"2026-06-19","totalAmount":6800,"responsiblePerson":"王强","priority":"中","deadline":"2026-06-20","currentHandler":"王强","loadingDetail":"冷链车京E·55555装车06:00","signDetail":"门店签收：赵主管08:45","differenceNote":"补正门店名从空改为石景山游乐园店","auditRemark":"重试补正：原门店名空，补正后成功"}`,
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
		VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), retryOrder6ID, "重试导入新增", string(models.StatusPending),
		users[2].ID, users[2].RealName, string(users[2].Role),
		"重试导入新增（含补正数据）：原门店名空，补正为石景山游乐园店，补正配送装车和签收信息",
		now.AddDate(0, 0, -2),
	)
	if err != nil {
		return err
	}

	retryBatch2ID := uuid.NewString()
	_, err = tx.Exec(
		`INSERT INTO import_records (id, batch_no, imported_at, imported_by, total_count, success_count, failure_count, retry_count, file_name)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		retryBatch2ID, "BATCH20260617001_R2", now.AddDate(0, 0, -1), users[2].RealName, 2, 1, 1, 2, "配送出库单_20260616.xlsx (重试2)",
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		uuid.NewString(), retryBatch2ID, nil, "PS20260619005", string(models.ImportConflict),
		0, "仍然冲突：订单已归档", 5, now.AddDate(0, 0, -1), failedDetailID1,
		`{"orderNo":"PS20260619005","storeName":"朝阳门店","deliveryDate":"2026-06-18","totalAmount":18500,"responsiblePerson":"张伟","priority":"高","deadline":"2026-06-19","currentHandler":"","loadingDetail":"冷链车京A·88888装车06:00","signDetail":"","differenceNote":"","auditRemark":"第二次重试：已归档仍无法覆盖"}`,
	)
	if err != nil {
		return err
	}

	order2ID = deliveryIDMap["PS20260619002"]
	_, err = tx.Exec(
		`UPDATE delivery_orders SET status = ?, current_handler = ?, loading_detail = ?, sign_detail = ?, difference_note = ?, audit_remark = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		string(models.StatusPending), "王强",
		"冷链车京B·66666装车05:45（补正后）",
		"门店签收：李主管09:30（补正后）",
		"原核验失败：缺少签收凭证，补正后重新提交",
		"重试补正覆盖：补充签收凭证，指定王强为处理人，状态回流待核验",
		now.AddDate(0, 0, -1), order2ID,
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO import_details (id, import_record_id, delivery_id, order_no, result_type, success, error_message, row_index, processed_at, is_retry, original_detail_id, raw_row_data)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		uuid.NewString(), retryBatch2ID, order2ID, "PS20260619002", string(models.ImportOverwrite),
		1, "", 2, now.AddDate(0, 0, -1), failedDetailID3,
		`{"orderNo":"PS20260619002","storeName":"海淀中关村店","deliveryDate":"2026-06-19","totalAmount":8900,"responsiblePerson":"王强","priority":"中","deadline":"2026-06-20","currentHandler":"王强","loadingDetail":"冷链车京B·66666装车05:45（补正后）","signDetail":"门店签收：李主管09:30（补正后）","differenceNote":"原核验失败：缺少签收凭证，补正后重新提交","auditRemark":"重试补正覆盖：补充签收凭证，指定王强为处理人，状态回流待核验"}`,
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO audit_trails (id, delivery_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), order2ID, "重试导入覆盖", string(models.StatusFailed), string(models.StatusPending),
		users[2].ID, users[2].RealName, string(users[2].Role),
		"重试导入覆盖（含补正数据）：原核验失败单据，补正配送装车、门店签收信息，指定处理人为王强，状态回流待核验，版本v2",
		now.AddDate(0, 0, -1),
	)
	if err != nil {
		return err
	}

	if err = tx.Commit(); err != nil {
		return err
	}

	log.Println("Database seeded successfully")
	return nil
}

func Close() {
	if DB != nil {
		DB.Close()
	}
}

func GetUserByUsername(username string) (*models.User, error) {
	var user models.User
	var roleStr string
	err := DB.QueryRow(
		"SELECT id, username, password, real_name, role, created_at FROM users WHERE username = ?",
		username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.RealName, &roleStr, &user.CreatedAt)
	if err != nil {
		return nil, err
	}
	user.Role = models.Role(roleStr)
	return &user, nil
}

func GetUserByRealName(realName string) (*models.User, error) {
	var user models.User
	var roleStr string
	err := DB.QueryRow(
		"SELECT id, username, password, real_name, role, created_at FROM users WHERE real_name = ?",
		realName,
	).Scan(&user.ID, &user.Username, &user.Password, &user.RealName, &roleStr, &user.CreatedAt)
	if err != nil {
		return nil, err
	}
	user.Role = models.Role(roleStr)
	return &user, nil
}

func GetAllUsers() ([]models.User, error) {
	rows, err := DB.Query("SELECT id, username, real_name, role, created_at FROM users ORDER BY created_at")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	users := []models.User{}
	for rows.Next() {
		var u models.User
		var roleStr string
		if err := rows.Scan(&u.ID, &u.Username, &u.RealName, &roleStr, &u.CreatedAt); err != nil {
			return nil, err
		}
		u.Role = models.Role(roleStr)
		users = append(users, u)
	}
	return users, nil
}

func init() {
	_ = os.Getenv("DEBUG")
}
