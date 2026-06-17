package database

import (
	"encoding/json"
	"hotel-complaint-system/models"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func Init(dbPath string) (*gorm.DB, error) {
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		return nil, err
	}

	err = db.AutoMigrate(
		&models.User{},
		&models.Complaint{},
		&models.Attachment{},
		&models.ComplaintLedger{},
		&models.ImportBatch{},
		&models.ImportRecord{},
	)
	if err != nil {
		return nil, err
	}

	return db, nil
}

func toJSON(v interface{}) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func Seed(db *gorm.DB) error {
	var count int64
	db.Model(&models.User{}).Count(&count)
	if count > 0 {
		return nil
	}

	passwordHash, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)

	users := []models.User{
		{Username: "registrar", Password: string(passwordHash), Name: "投诉处理登记员", Role: models.RoleRegistrar},
		{Username: "auditor", Password: string(passwordHash), Name: "投诉处理审核主管", Role: models.RoleAuditor},
		{Username: "reviewer", Password: string(passwordHash), Name: "酒店集团复核负责人", Role: models.RoleReviewer},
	}
	for _, u := range users {
		if err := db.Create(&u).Error; err != nil {
			return err
		}
	}

	now := time.Now()
	past := now.AddDate(0, 0, -10)
	future := now.AddDate(0, 0, 10)
	overduePast := now.AddDate(0, 0, -2)

	complaints := []models.Complaint{
		{
			ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			GuestName: "张先生", RoomNo: "8801", HotelName: "集团总部大酒店",
			ComplaintContent: "住客投诉房间空调不制冷，要求更换房间。",
			ComplaintTime: past, CurrentPhase: models.PhaseReview,
			Status: models.StatusSigned, HasException: false, IsOverdue: false,
			RemedyDeadline: future,
			RemedyContent: "已更换至行政套房8888，赠送果盘和红酒致歉，客人表示满意。",
			RemedyCompletedAt: &now,
			ManagerReview: "工程部排查发现空调压缩机故障，已安排检修。完善巡检制度。",
			ReviewCompletedAt: &now,
			ArchiveCompletedAt: &now,
			RegistrarID: &users[0].ID, AuditorID: &users[1].ID, ReviewerID: &users[2].ID,
		},
		{
			ComplaintNo: "CP20240002", BatchNo: "BATCH20240101", Source: "电话投诉",
			GuestName: "李女士", RoomNo: "6602", HotelName: "集团总部大酒店",
			ComplaintContent: "住客投诉早餐菜品不足，服务态度差。",
			ComplaintTime: now.AddDate(0, 0, -3), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusExceptionBack, HasException: true,
			ExceptionType: models.ExceptionTypeMissingMaterial,
			ExceptionReason: "缺少投诉现场照片附件、客人书面确认材料",
			IsOverdue: false, RemedyDeadline: future,
			RegistrarID: &users[0].ID,
		},
		{
			ComplaintNo: "CP20240003", BatchNo: "BATCH20240102", Source: "前台登记",
			GuestName: "王先生", RoomNo: "5503", HotelName: "集团度假酒店",
			ComplaintContent: "住客投诉泳池水质浑浊，皮肤出现红疹。",
			ComplaintTime: now.AddDate(0, 0, -5), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusExceptionBack, HasException: true,
			ExceptionType: models.ExceptionTypeTimeout,
			ExceptionReason: "补救措施办理超时，已超过补救截止日期2天，系统拦截并停回异常回传队列",
			IsOverdue: true, RemedyDeadline: overduePast,
			RegistrarID: &users[0].ID,
		},
		{
			ComplaintNo: "CP20240004", BatchNo: "BATCH20240102", Source: "线上平台",
			GuestName: "赵女士", RoomNo: "3305", HotelName: "集团商务酒店",
			ComplaintContent: "住客投诉夜间噪音过大，影响休息。",
			ComplaintTime: now.AddDate(0, 0, -2), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusExceptionBack, HasException: true,
			ExceptionType: models.ExceptionTypeReturned,
			ExceptionReason: "审核主管退回补正：投诉内容描述不清晰，需补充具体时间段和噪音来源",
			IsOverdue: false, RemedyDeadline: future,
			RegistrarID: &users[0].ID,
		},
		{
			ComplaintNo: "CP20240005", BatchNo: "BATCH20240103", Source: "总部转办",
			GuestName: "孙先生", RoomNo: "2208", HotelName: "集团精品酒店",
			ComplaintContent: "住客投诉结账时多收费用，要求退款并道歉。",
			ComplaintTime: now.AddDate(0, 0, -1), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusPendingSign, HasException: false,
			IsOverdue: false, RemedyDeadline: future,
		},
		{
			ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			GuestName: "周先生", RoomNo: "1101", HotelName: "集团总部大酒店",
			ComplaintContent: "住客投诉健身房器械损坏，未及时维修。",
			ComplaintTime: now.AddDate(0, 0, -4), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusExceptionBack, HasException: true,
			ExceptionType: models.ExceptionTypeStatusConflict,
			ExceptionReason: "状态冲突：已在经理复盘阶段，不可再次办理补救措施（重复办理拦截）",
			IsOverdue: false, RemedyDeadline: future,
			RegistrarID: &users[0].ID, AuditorID: &users[1].ID, ReviewerID: &users[2].ID,
			ManagerReview: "已完成经理复盘",
		},
		{
			ComplaintNo: "CP20240007", BatchNo: "BATCH20240104", Source: "线上平台",
			GuestName: "吴女士", RoomNo: "7702", HotelName: "集团度假酒店",
			ComplaintContent: "住客投诉房间 Wi-Fi 信号弱，无法正常办公。",
			ComplaintTime: now.AddDate(0, 0, -6), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusExceptionBack, HasException: true,
			ExceptionType: models.ExceptionTypeDuplicate,
			ExceptionReason: "重复导入拦截：投诉单号 CP20240007 已存在（原批次 BATCH20240103），检测到字段差异",
			IsOverdue: false, RemedyDeadline: future,
			RegistrarID: &users[0].ID,
		},
		{
			ComplaintNo: "CP20240008", BatchNo: "BATCH20240105", Source: "电话投诉",
			GuestName: "郑先生", RoomNo: "9903", HotelName: "集团商务酒店",
			ComplaintContent: "住客投诉电梯故障被困，紧急呼叫无人响应。",
			ComplaintTime: now.AddDate(0, 0, -3), CurrentPhase: models.PhaseComplaint,
			Status: models.StatusSigned, HasException: false,
			IsOverdue: false, RemedyDeadline: future,
			RegistrarID: &users[0].ID,
		},
		{
			ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			GuestName: "黄先生", RoomNo: "6688", HotelName: "集团总部大酒店",
			ComplaintContent: "住客投诉客房送餐服务超时且餐品温度不足，引发客人强烈不满。",
			ComplaintTime: now.AddDate(0, 0, -4), CurrentPhase: models.PhaseReview,
			Status: models.StatusSigned, HasException: false,
			IsOverdue: false, RemedyDeadline: future,
			RemedyContent: "已立即为客人重新制作并免费升级至行政酒廊晚餐，赠送餐饮券500元致歉，客人表示接受。",
			RemedyCompletedAt: &now,
			ManagerReview: "已约谈餐饮部经理，完善送餐流程时效管控，新增餐品保温盖，培训送餐员路线优化。",
			ReviewCompletedAt: &now,
			ArchiveCompletedAt: &now,
			RegistrarID: &users[0].ID, AuditorID: &users[1].ID, ReviewerID: &users[2].ID,
		},
	}
	for _, c := range complaints {
		if err := db.Create(&c).Error; err != nil {
			return err
		}
	}

	batches := []models.ImportBatch{
		{
			BatchNo: "BATCH20240101", Source: "线上平台", FileName: "投诉工单_20240101.xlsx",
			TotalCount: 2, SuccessCount: 2, ExceptionCount: 0, DuplicateCount: 0, DiffCount: 0,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240102", Source: "电话投诉", FileName: "投诉工单_20240102.xlsx",
			TotalCount: 3, SuccessCount: 0, ExceptionCount: 3, DuplicateCount: 0, DiffCount: 1,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240103", Source: "总部转办", FileName: "投诉工单_20240103.xlsx",
			TotalCount: 2, SuccessCount: 0, ExceptionCount: 2, DuplicateCount: 0, DiffCount: 0,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240104", Source: "线上平台", FileName: "投诉工单_重复回填演示.xlsx",
			TotalCount: 1, SuccessCount: 0, ExceptionCount: 1, DuplicateCount: 1, DiffCount: 1,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240105", Source: "电话投诉", FileName: "投诉工单_补正演示.xlsx",
			TotalCount: 1, SuccessCount: 1, ExceptionCount: 0, DuplicateCount: 0, DiffCount: 0,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240106", Source: "总部转办", FileName: "投诉工单_完整闭环演示.xlsx",
			TotalCount: 1, SuccessCount: 1, ExceptionCount: 0, DuplicateCount: 0, DiffCount: 0,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
	}
	for _, b := range batches {
		if err := db.Create(&b).Error; err != nil {
			return err
		}
	}

	attachments := []models.Attachment{
		{ComplaintID: 1, FileName: "投诉记录登记表.pdf", FileType: "application/pdf", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 51200},
		{ComplaintID: 1, FileName: "客人信息确认单.jpg", FileType: "image/jpeg", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 76800},
		{ComplaintID: 1, FileName: "空调维修单.pdf", FileType: "application/pdf", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 102400},
		{ComplaintID: 1, FileName: "客人满意度确认单.jpg", FileType: "image/jpeg", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 204800},
		{ComplaintID: 1, FileName: "经理复盘报告.pdf", FileType: "application/pdf", Phase: models.PhaseReview, UploadedBy: users[2].ID, FileSize: 307200},
		{ComplaintID: 6, FileName: "投诉记录登记表.pdf", FileType: "application/pdf", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 51200},
		{ComplaintID: 6, FileName: "健身房巡检记录.pdf", FileType: "application/pdf", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 80000},
		{ComplaintID: 6, FileName: "复盘报告_健身房.pdf", FileType: "application/pdf", Phase: models.PhaseReview, UploadedBy: users[2].ID, FileSize: 90000},
		{ComplaintID: 8, FileName: "电梯故障报告.pdf", FileType: "application/pdf", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 45000},
		{ComplaintID: 8, FileName: "客人确认签字单.jpg", FileType: "image/jpeg", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 68000},
		{ComplaintID: 9, FileName: "客房送餐投诉登记表.pdf", FileType: "application/pdf", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 52000},
		{ComplaintID: 9, FileName: "客人确认单.jpg", FileType: "image/jpeg", Phase: models.PhaseComplaint, UploadedBy: users[0].ID, FileSize: 71000},
		{ComplaintID: 9, FileName: "补救措施签收单.pdf", FileType: "application/pdf", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 95000},
		{ComplaintID: 9, FileName: "餐饮部整改报告.pdf", FileType: "application/pdf", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 138000},
		{ComplaintID: 9, FileName: "经理复盘报告.pdf", FileType: "application/pdf", Phase: models.PhaseReview, UploadedBy: users[2].ID, FileSize: 210000},
		{ComplaintID: 9, FileName: "整改培训签到表.jpg", FileType: "image/jpeg", Phase: models.PhaseReview, UploadedBy: users[2].ID, FileSize: 156000},
	}
	for _, a := range attachments {
		if err := db.Create(&a).Error; err != nil {
			return err
		}
	}

	importRecords := []models.ImportRecord{
		{
			BatchID: 4, BatchNo: "BATCH20240104", ComplaintID: 7, ComplaintNo: "CP20240007",
			RowIndex: 1, IsSuccess: false, IsException: true, IsDuplicate: true, IsDiff: true,
			DuplicateOf: "CP20240007",
			ExceptionType: models.ExceptionTypeDuplicate,
			ExceptionReason: "重复导入拦截：投诉单号 CP20240007 已存在（批次 BATCH20240103）",
			OriginalData: `{"complaint_no":"CP20240007","guest_name":"吴女士(更新)","room_no":"7702","hotel_name":"集团度假酒店","complaint_content":"住客投诉房间Wi-Fi信号弱"}`,
			DiffData:  `{"guest_name":{"old":"吴女士","new":"吴女士(更新)"},"complaint_content":{"old":"住客投诉房间 Wi-Fi 信号弱，无法正常办公。","new":"住客投诉房间Wi-Fi信号弱"}}`,
		},
		{
			BatchID: 5, BatchNo: "BATCH20240105", ComplaintID: 8, ComplaintNo: "CP20240008",
			RowIndex: 1, IsSuccess: true, IsException: false, IsDuplicate: false, IsDiff: false,
			OriginalData: `{"complaint_no":"CP20240008","guest_name":"郑先生","room_no":"9903","hotel_name":"集团商务酒店","complaint_content":"住客投诉电梯故障被困，紧急呼叫无人响应。"}`,
		},
		{
			BatchID: 6, BatchNo: "BATCH20240106", ComplaintID: 9, ComplaintNo: "CP20240009",
			RowIndex: 1, IsSuccess: true, IsException: false, IsDuplicate: false, IsDiff: false,
			OriginalData: `{"complaint_no":"CP20240009","guest_name":"黄先生","room_no":"6688","hotel_name":"集团总部大酒店","complaint_content":"住客投诉客房送餐服务超时且餐品温度不足，引发客人强烈不满。"}`,
		},
	}
	for _, r := range importRecords {
		if err := db.Create(&r).Error; err != nil {
			return err
		}
	}

	ledgers := []models.ComplaintLedger{
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240001","complaint_content":"住客投诉房间空调不制冷，要求更换房间。"}`,
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign", "registrar_id": nil}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed", "registrar_id": users[0].ID}),
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseRemedy,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管办理补救措施完成",
			OriginalData: toJSON(map[string]interface{}{"remedy_content": "", "current_phase": "complaint"}),
			DiffData:     toJSON(map[string]interface{}{"remedy_content": "已更换至行政套房8888，赠送果盘和红酒致歉", "from_phase": "complaint", "to_phase": "remedy"}),
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "review", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseRemedy, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "集团复核负责人完成经理复盘",
			OriginalData: toJSON(map[string]interface{}{"manager_review": "", "current_phase": "remedy"}),
			DiffData:     toJSON(map[string]interface{}{"manager_review": "工程部排查发现空调压缩机故障，已安排检修。完善巡检制度。", "from_phase": "remedy", "to_phase": "review"}),
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "archive", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "投诉处理单归档完成",
			OriginalData: toJSON(map[string]interface{}{"manager_review": "工程部排查发现空调压缩机故障", "current_phase": "review"}),
			DiffData:     toJSON(map[string]interface{}{"archive_completed_at": now.Format(time.RFC3339)}),
		},

		{
			ComplaintID: 2, ComplaintNo: "CP20240002", BatchNo: "BATCH20240101", Source: "电话投诉",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建", ExceptionType: models.ExceptionTypeMissingMaterial,
			ExceptionReason: "缺少投诉现场照片附件、客人书面确认材料",
			OriginalData: `{"complaint_no":"CP20240002","complaint_content":"住客投诉早餐菜品不足，服务态度差。"}`,
		},
		{
			ComplaintID: 2, ComplaintNo: "CP20240002", BatchNo: "BATCH20240101", Source: "电话投诉",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign"}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed"}),
		},
		{
			ComplaintID: 2, ComplaintNo: "CP20240002", BatchNo: "BATCH20240101", Source: "电话投诉",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "拦截异常，停回异常回传队列（原状态：signed，原阶段：complaint）",
			ExceptionType: models.ExceptionTypeMissingMaterial,
			ExceptionReason: "缺少住客投诉阶段必要附件（投诉记录、客人信息确认材料）",
			OriginalData: toJSON(map[string]interface{}{"status": "signed", "has_exception": false}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "signed", "to_status": "exception_back", "exception_type": "missing_material"}),
		},

		{
			ComplaintID: 3, ComplaintNo: "CP20240003", BatchNo: "BATCH20240102", Source: "前台登记",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240003","complaint_content":"住客投诉泳池水质浑浊，皮肤出现红疹。"}`,
		},
		{
			ComplaintID: 3, ComplaintNo: "CP20240003", BatchNo: "BATCH20240102", Source: "前台登记",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign"}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed"}),
		},
		{
			ComplaintID: 3, ComplaintNo: "CP20240003", BatchNo: "BATCH20240102", Source: "前台登记",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "拦截异常，停回异常回传队列（原状态：signed，原阶段：complaint）",
			ExceptionType: models.ExceptionTypeTimeout,
			ExceptionReason: "补救措施办理超时，已超过补救截止日期2天，系统拦截并停回异常回传队列",
			OriginalData: toJSON(map[string]interface{}{"status": "signed", "has_exception": false, "is_overdue": false}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "signed", "to_status": "exception_back", "exception_type": "timeout", "is_overdue": true}),
		},

		{
			ComplaintID: 4, ComplaintNo: "CP20240004", BatchNo: "BATCH20240102", Source: "线上平台",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240004","complaint_content":"住客投诉夜间噪音过大，影响休息。"}`,
		},
		{
			ComplaintID: 4, ComplaintNo: "CP20240004", BatchNo: "BATCH20240102", Source: "线上平台",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign"}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed"}),
		},
		{
			ComplaintID: 4, ComplaintNo: "CP20240004", BatchNo: "BATCH20240102", Source: "线上平台",
			ActionType: "return", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管退回补正",
			ExceptionType: models.ExceptionTypeReturned,
			ExceptionReason: "审核主管退回补正：投诉内容描述不清晰，需补充具体时间段和噪音来源",
			OriginalData: toJSON(map[string]interface{}{"status": "signed", "has_exception": false}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "signed", "to_status": "exception_back", "exception_reason": "投诉内容描述不清晰，需补充具体时间段和噪音来源"}),
		},

		{
			ComplaintID: 5, ComplaintNo: "CP20240005", BatchNo: "BATCH20240103", Source: "总部转办",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建（待签收）",
			OriginalData: `{"complaint_no":"CP20240005","complaint_content":"住客投诉结账时多收费用，要求退款并道歉。"}`,
		},

		{
			ComplaintID: 6, ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240006","complaint_content":"住客投诉健身房器械损坏，未及时维修。"}`,
		},
		{
			ComplaintID: 6, ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign"}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed"}),
		},
		{
			ComplaintID: 6, ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseRemedy,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管办理补救措施完成",
			OriginalData: toJSON(map[string]interface{}{"remedy_content": "", "current_phase": "complaint"}),
			DiffData:     toJSON(map[string]interface{}{"from_phase": "complaint", "to_phase": "remedy", "remedy_content": "已联系器械厂商上门维修，给客人升级健身权益"}),
		},
		{
			ComplaintID: 6, ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			ActionType: "review", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseRemedy, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "集团复核负责人完成经理复盘",
			OriginalData: toJSON(map[string]interface{}{"manager_review": "", "current_phase": "remedy"}),
			DiffData:     toJSON(map[string]interface{}{"from_phase": "remedy", "to_phase": "review", "manager_review": "已完成经理复盘"}),
		},
		{
			ComplaintID: 6, ComplaintNo: "CP20240006", BatchNo: "BATCH20240103", Source: "线上平台",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "拦截异常，停回异常回传队列（原状态：signed，原阶段：review）",
			ExceptionType: models.ExceptionTypeStatusConflict,
			ExceptionReason: "状态冲突：已在经理复盘阶段，不可再次办理补救措施（重复办理拦截）",
			OriginalData: toJSON(map[string]interface{}{"status": "signed", "current_phase": "review", "has_exception": false}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "signed", "to_status": "exception_back", "exception_type": "status_conflict", "triggered_by": "重复办理补救措施"}),
		},

		{
			ComplaintID: 7, ComplaintNo: "CP20240007", BatchNo: "BATCH20240104", Source: "线上平台",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建（首次）",
			OriginalData: `{"complaint_no":"CP20240007","complaint_content":"住客投诉房间 Wi-Fi 信号弱，无法正常办公。"}`,
		},
		{
			ComplaintID: 7, ComplaintNo: "CP20240007", BatchNo: "BATCH20240104", Source: "线上平台",
			ActionType: "duplicate", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "拦截异常，停回异常回传队列（原状态：signed，原阶段：complaint）",
			ExceptionType: models.ExceptionTypeDuplicate,
			ExceptionReason: "重复导入拦截：投诉单号 CP20240007 已存在（原批次 BATCH20240103），检测到字段差异",
			DuplicateOf: "CP20240007",
			OriginalData: `{"complaint_no":"CP20240007","guest_name":"吴女士","complaint_content":"住客投诉房间 Wi-Fi 信号弱，无法正常办公。"}`,
			DiffData:     `{"guest_name":{"old":"吴女士","new":"吴女士(更新)"},"complaint_content":{"old":"住客投诉房间 Wi-Fi 信号弱，无法正常办公。","new":"住客投诉房间Wi-Fi信号弱"}}`,
		},

		{
			ComplaintID: 8, ComplaintNo: "CP20240008", BatchNo: "BATCH20240105", Source: "电话投诉",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240008","complaint_content":"住客投诉电梯故障被困，紧急呼叫无人响应。"}`,
		},
		{
			ComplaintID: 8, ComplaintNo: "CP20240008", BatchNo: "BATCH20240105", Source: "电话投诉",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign", "registrar_id": nil}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed", "registrar_id": users[0].ID}),
		},
		{
			ComplaintID: 8, ComplaintNo: "CP20240008", BatchNo: "BATCH20240105", Source: "电话投诉",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "拦截异常，停回异常回传队列（原状态：signed，原阶段：complaint）",
			ExceptionType: models.ExceptionTypeMissingMaterial,
			ExceptionReason: "缺少住客投诉阶段必要附件（投诉记录、客人信息确认材料）",
			OriginalData: toJSON(map[string]interface{}{"status": "signed", "has_exception": false}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "signed", "to_status": "exception_back", "exception_type": "missing_material"}),
		},
		{
			ComplaintID: 8, ComplaintNo: "CP20240008", BatchNo: "BATCH20240105", Source: "电话投诉",
			ActionType: "correct", FromStatus: models.StatusExceptionBack, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员补正完成：补充投诉现场照片和客人书面确认材料",
			OriginalData: toJSON(map[string]interface{}{"complaint_content": "住客投诉电梯故障被困，紧急呼叫无人响应。", "has_exception": true, "exception_type": "missing_material"}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "exception_back", "to_status": "signed", "has_exception": false, "exception_type": "", "remark": "补充投诉现场照片和客人书面确认材料"}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
			OriginalData: `{"complaint_no":"CP20240009","complaint_content":"住客投诉客房送餐服务超时且餐品温度不足，引发客人强烈不满。"}`,
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusPendingSign, ToStatus: models.StatusPendingSign,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员补充阶段附件：客房送餐投诉登记表.pdf",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "complaint"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "客房送餐投诉登记表.pdf", "file_type": "application/pdf", "phase": "complaint", "file_size": 52000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusPendingSign, ToStatus: models.StatusPendingSign,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员补充阶段附件：客人确认单.jpg",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "complaint"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "客人确认单.jpg", "file_type": "image/jpeg", "phase": "complaint", "file_size": 71000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
			OriginalData: toJSON(map[string]interface{}{"status": "pending_sign", "registrar_id": nil}),
			DiffData:     toJSON(map[string]interface{}{"from_status": "pending_sign", "to_status": "signed", "registrar_id": users[0].ID}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管补充补救措施阶段附件：补救措施签收单.pdf",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "complaint"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "补救措施签收单.pdf", "file_type": "application/pdf", "phase": "remedy", "file_size": 95000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseRemedy,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管办理完成：已为客人升级行政酒廊晚餐并致歉",
			OriginalData: toJSON(map[string]interface{}{"current_phase": "complaint", "remedy_content": nil, "auditor_id": nil}),
			DiffData:     toJSON(map[string]interface{}{"from_phase": "complaint", "to_phase": "remedy", "auditor_id": users[1].ID, "remedy_content": "已立即为客人重新制作并免费升级至行政酒廊晚餐，赠送餐饮券500元致歉，客人表示接受。"}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseRemedy, ToPhase: models.PhaseRemedy,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管补充补救措施阶段附件：餐饮部整改报告.pdf",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "remedy"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "餐饮部整改报告.pdf", "file_type": "application/pdf", "phase": "remedy", "file_size": 138000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "review", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseRemedy, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "复核负责人经理复盘完成：约谈餐饮部经理，完善送餐流程时效管控",
			OriginalData: toJSON(map[string]interface{}{"current_phase": "remedy", "manager_review": nil, "reviewer_id": nil}),
			DiffData:     toJSON(map[string]interface{}{"from_phase": "remedy", "to_phase": "review", "reviewer_id": users[2].ID, "manager_review": "已约谈餐饮部经理，完善送餐流程时效管控，新增餐品保温盖，培训送餐员路线优化。"}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "复核负责人补充复盘阶段附件：经理复盘报告.pdf",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "review"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "经理复盘报告.pdf", "file_type": "application/pdf", "phase": "review", "file_size": 210000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "add_attachment", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "复核负责人补充复盘阶段附件：整改培训签到表.jpg",
			OriginalData: toJSON(map[string]interface{}{"complaint_id": 9, "phase": "review"}),
			DiffData:     toJSON(map[string]interface{}{"file_name": "整改培训签到表.jpg", "file_type": "image/jpeg", "phase": "review", "file_size": 156000}),
		},
		{
			ComplaintID: 9, ComplaintNo: "CP20240009", BatchNo: "BATCH20240106", Source: "总部转办",
			ActionType: "archive", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "复核负责人完成归档：三段式办理闭环结束",
			OriginalData: toJSON(map[string]interface{}{"archive_completed_at": nil}),
			DiffData:     toJSON(map[string]interface{}{"archive_completed_at": "now", "remark": "三段式办理闭环结束"}),
		},
	}
	for _, l := range ledgers {
		if err := db.Create(&l).Error; err != nil {
			return err
		}
	}

	return nil
}
