package database

import (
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
			ComplaintTime: past, CurrentPhase: models.PhaseComplaint,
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
			ComplaintTime: now.AddDate(0, 0, -5), CurrentPhase: models.PhaseRemedy,
			Status: models.StatusSigned, HasException: true,
			ExceptionType: models.ExceptionTypeTimeout,
			ExceptionReason: "补救措施办理超时，已超过补救截止日期2天",
			IsOverdue: true, RemedyDeadline: overduePast,
			RegistrarID: &users[0].ID, AuditorID: &users[1].ID,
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
			TotalCount: 3, SuccessCount: 1, ExceptionCount: 1, DuplicateCount: 0, DiffCount: 1,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
		{
			BatchNo: "BATCH20240103", Source: "总部转办", FileName: "投诉工单_20240103.xlsx",
			TotalCount: 1, SuccessCount: 0, ExceptionCount: 1, DuplicateCount: 0, DiffCount: 0,
			ImportedBy: users[0].ID, ImportedByName: users[0].Name, Status: "completed",
		},
	}
	for _, b := range batches {
		if err := db.Create(&b).Error; err != nil {
			return err
		}
	}

	attachments := []models.Attachment{
		{ComplaintID: 1, FileName: "空调维修单.pdf", FileType: "application/pdf", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 102400},
		{ComplaintID: 1, FileName: "客人确认单.jpg", FileType: "image/jpeg", Phase: models.PhaseRemedy, UploadedBy: users[1].ID, FileSize: 204800},
		{ComplaintID: 1, FileName: "经理复盘报告.pdf", FileType: "application/pdf", Phase: models.PhaseReview, UploadedBy: users[2].ID, FileSize: 307200},
	}
	for _, a := range attachments {
		if err := db.Create(&a).Error; err != nil {
			return err
		}
	}

	ledgers := []models.ComplaintLedger{
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建",
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "sign", FromStatus: models.StatusPendingSign, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "登记员签收完成",
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "handle", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseRemedy,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管办理补救措施",
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "review", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseRemedy, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "集团复核负责人完成经理复盘",
		},
		{
			ComplaintID: 1, ComplaintNo: "CP20240001", BatchNo: "BATCH20240101", Source: "线上平台",
			ActionType: "archive", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			FromPhase: models.PhaseReview, ToPhase: models.PhaseReview,
			OperatorID: users[2].ID, OperatorName: users[2].Name, OperatorRole: users[2].Role,
			Remark: "投诉处理单归档完成",
		},
		{
			ComplaintID: 2, ComplaintNo: "CP20240002", BatchNo: "BATCH20240101", Source: "电话投诉",
			ActionType: "import", OperatorID: users[0].ID, OperatorName: users[0].Name, OperatorRole: users[0].Role,
			Remark: "批量导入创建，标记异常",
			ExceptionType: models.ExceptionTypeMissingMaterial, ExceptionReason: "缺少投诉现场照片附件、客人书面确认材料",
		},
		{
			ComplaintID: 3, ComplaintNo: "CP20240003", BatchNo: "BATCH20240102", Source: "前台登记",
			ActionType: "timeout", FromStatus: models.StatusSigned, ToStatus: models.StatusSigned,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "补救措施办理超时，自动标记逾期",
			ExceptionType: models.ExceptionTypeTimeout, ExceptionReason: "补救措施办理超时，已超过补救截止日期2天",
		},
		{
			ComplaintID: 4, ComplaintNo: "CP20240004", BatchNo: "BATCH20240102", Source: "线上平台",
			ActionType: "return", FromStatus: models.StatusSigned, ToStatus: models.StatusExceptionBack,
			FromPhase: models.PhaseComplaint, ToPhase: models.PhaseComplaint,
			OperatorID: users[1].ID, OperatorName: users[1].Name, OperatorRole: users[1].Role,
			Remark: "审核主管退回补正",
			ExceptionType: models.ExceptionTypeReturned, ExceptionReason: "审核主管退回补正：投诉内容描述不清晰，需补充具体时间段和噪音来源",
		},
	}
	for _, l := range ledgers {
		if err := db.Create(&l).Error; err != nil {
			return err
		}
	}

	return nil
}
