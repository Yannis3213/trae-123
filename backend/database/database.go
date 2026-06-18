package database

import (
	"fmt"
	"log"
	"os"
	"time"

	"driver-review-system/models"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func Connect() {
	os.MkdirAll("./data", 0755)
	db, err := gorm.Open(sqlite.Open("./data/driver_review.db"), &gorm.Config{})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	DB = db

	err = DB.AutoMigrate(
		&models.User{},
		&models.DriverReview{},
		&models.Correction{},
		&models.Evidence{},
		&models.StatusHistory{},
		&models.AuditLog{},
	)
	if err != nil {
		log.Fatalf("Failed to migrate database: %v", err)
	}

	Seed()
}

func addAuditLog(reviewID uint, action models.AuditAction, detail, operator string,
	opRole models.UserRole, fromStatus, toStatus, fromHandler, toHandler,
	exceptionType, remark string, createdAt time.Time) {
	DB.Create(&models.AuditLog{
		ReviewID:      reviewID,
		Action:        action,
		ActionDetail:  detail,
		Operator:      operator,
		OperatorRole:  opRole,
		FromStatus:    fromStatus,
		ToStatus:      toStatus,
		FromHandler:   fromHandler,
		ToHandler:     toHandler,
		ExceptionType: exceptionType,
		Remark:        remark,
		CreatedAt:     createdAt,
	})
}

func Seed() {
	var userCount int64
	DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return
	}

	users := []models.User{
		{Username: "kefu", Password: "123456", Name: "客服专员-张三", Role: models.RoleCustomerService},
		{Username: "diaodu", Password: "123456", Name: "调度主管-李四", Role: models.RoleDispatcher},
		{Username: "yunying", Password: "123456", Name: "运营经理-王五", Role: models.RoleOperations},
	}
	for _, u := range users {
		DB.Create(&u)
	}

	now := time.Now()

	r1 := models.DriverReview{
		ReviewNo:       fmt.Sprintf("DR%s001", now.Format("20060102")),
		DriverID:       "DRV001",
		DriverName:     "正常司机-刘建国",
		Phone:          "13800138001",
		IDCardNo:       "110101198001011234",
		VehiclePlate:   "京A12345",
		Status:         models.StatusSynced,
		Exception:      models.ExceptionNone,
		LicenseStatus:  "已通过",
		DispatchLimit:  "无限制",
		CurrentHandler: "运营经理-王五",
		CurrentRole:    models.RoleOperations,
		SubmittedAt:    &now,
		VerifiedAt:     &now,
		ArchivedAt:     &now,
		DueDate:        now.AddDate(0, 0, 15),
		CreatedBy:      "客服专员-张三",
		CreatedRole:    models.RoleCustomerService,
		LastAction:     "复核归档",
		LastOperator:   "运营经理-王五",
		LastActionAt:   &now,
	}
	DB.Create(&r1)
	addAuditLog(r1.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -3))
	addAuditLog(r1.ID, models.AuditVerify, "调度主管核验证照和派车限制", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "调度主管-李四", "正常", "证照齐全，派车无限制", now.AddDate(0, 0, -2))
	addAuditLog(r1.ID, models.AuditApprove, "核验通过，流转运营经理", "调度主管-李四", models.RoleDispatcher,
		"待审核", "审核通过", "调度主管-李四", "运营经理-王五", "正常", "核验通过", now.AddDate(0, 0, -1))
	addAuditLog(r1.ID, models.AuditArchive, "复核完成，同步至派车系统", "运营经理-王五", models.RoleOperations,
		"审核通过", "已同步", "运营经理-王五", "运营经理-王五", "正常", "已同步派车系统", now)
	DB.Create(&models.StatusHistory{ReviewID: r1.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -3)})
	DB.Create(&models.StatusHistory{ReviewID: r1.ID, FromStatus: models.StatusPending, ToStatus: models.StatusApproved, Operator: "调度主管-李四", OperatorRole: models.RoleDispatcher, Remark: "核验通过", CreatedAt: now.AddDate(0, 0, -1)})
	DB.Create(&models.StatusHistory{ReviewID: r1.ID, FromStatus: models.StatusApproved, ToStatus: models.StatusSynced, Operator: "运营经理-王五", OperatorRole: models.RoleOperations, Remark: "已同步至派车系统", CreatedAt: now})

	r2 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s002", now.Format("20060102")),
		DriverID:        "DRV002",
		DriverName:      "缺材料司机-陈志强",
		Phone:           "13800138002",
		IDCardNo:        "110101198202022345",
		VehiclePlate:    "京B23456",
		Status:          models.StatusPending,
		Exception:       models.ExceptionMissingDocs,
		LicenseStatus:   "未核验",
		DispatchLimit:   "未核验",
		CurrentHandler:  "调度主管-李四",
		CurrentRole:     models.RoleDispatcher,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, 3),
		ExceptionReason: "缺少道路运输证复印件",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "异常标记",
		LastOperator:    "调度主管-李四",
		LastActionAt:    &now,
	}
	DB.Create(&r2)
	addAuditLog(r2.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -2))
	addAuditLog(r2.ID, models.AuditException, "标记缺材料异常", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "调度主管-李四", "缺材料", "缺少道路运输证复印件", now)
	DB.Create(&models.StatusHistory{ReviewID: r2.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -2)})
	DB.Create(&models.Correction{
		ReviewID: r2.ID, Content: "补充道路运输证复印件", ExceptionType: "缺材料",
		InitiatedBy: "调度主管-李四", InitiatedRole: models.RoleDispatcher,
		ReturnTo: "客服专员-张三", ReturnRole: models.RoleCustomerService,
		Remark:    "请尽快补充材料",
		CreatedAt: now,
	})

	r3 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s003", now.Format("20060102")),
		DriverID:        "DRV003",
		DriverName:      "逾期司机-王大勇",
		Phone:           "13800138003",
		IDCardNo:        "110101197503033456",
		VehiclePlate:    "京C34567",
		Status:          models.StatusPending,
		Exception:       models.ExceptionOverdue,
		LicenseStatus:   "待补证",
		DispatchLimit:   "已限制派车",
		CurrentHandler:  "调度主管-李四",
		CurrentRole:     models.RoleDispatcher,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, -5),
		IsOverdue:       true,
		ExceptionReason: "驾驶证已过期5天，已影响派车，需尽快补办",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "异常标记",
		LastOperator:    "调度主管-李四",
		LastActionAt:    &now,
	}
	DB.Create(&r3)
	addAuditLog(r3.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -10))
	addAuditLog(r3.ID, models.AuditException, "标记逾期，已限制派车", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "调度主管-李四", "逾期", "驾驶证已过期5天，已影响派车", now)
	DB.Create(&models.StatusHistory{ReviewID: r3.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -10)})

	r4 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s004", now.Format("20060102")),
		DriverID:        "DRV004",
		DriverName:      "退回补正司机-赵晓峰",
		Phone:           "13800138004",
		IDCardNo:        "110101198804044567",
		VehiclePlate:    "京D45678",
		Status:          models.StatusPending,
		Exception:       models.ExceptionReturned,
		LicenseStatus:   "核验退回",
		DispatchLimit:   "临时限制",
		CurrentHandler:  "客服专员-张三",
		CurrentRole:     models.RoleCustomerService,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, 7),
		ExceptionReason: "从业资格证照片模糊，请重新上传清晰版本",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "退回补正",
		LastOperator:    "调度主管-李四",
		LastActionAt:    &now,
	}
	DB.Create(&r4)
	addAuditLog(r4.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -3))
	addAuditLog(r4.ID, models.AuditReturn, "退回补正：从业资格证照片模糊", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "客服专员-张三", "退回补正", "请重新上传清晰的从业资格证", now)
	DB.Create(&models.StatusHistory{ReviewID: r4.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -3)})
	DB.Create(&models.StatusHistory{ReviewID: r4.ID, FromStatus: models.StatusPending, ToStatus: models.StatusPending, Operator: "调度主管-李四", OperatorRole: models.RoleDispatcher, Remark: "退回补正：从业资格证照片模糊", CreatedAt: now})
	DB.Create(&models.Correction{
		ReviewID: r4.ID, Content: "从业资格证照片模糊，需要重新上传清晰的扫描件", ExceptionType: "退回补正",
		InitiatedBy: "调度主管-李四", InitiatedRole: models.RoleDispatcher,
		ReturnTo: "客服专员-张三", ReturnRole: models.RoleCustomerService,
		IsResolved: false,
		Remark:     "请在3个工作日内补正",
		CreatedAt:  now,
	})
	DB.Create(&models.Evidence{
		ReviewID: r4.ID, EvidenceType: "驾驶证", FileName: "driver_license_004.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -3),
	})
	DB.Create(&models.Evidence{
		ReviewID: r4.ID, EvidenceType: "从业资格证", FileName: "qualification_004_blur.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService,
		Remark: "照片模糊，待重传", CreatedAt: now.AddDate(0, 0, -3),
	})

	r5 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s005", now.Format("20060102")),
		DriverID:        "DRV005",
		DriverName:      "状态冲突司机-孙明辉",
		Phone:           "13800138005",
		IDCardNo:        "110101199005055678",
		VehiclePlate:    "京E56789",
		Status:          models.StatusPending,
		Exception:       models.ExceptionConflict,
		LicenseStatus:   "状态异常",
		DispatchLimit:   "待确认",
		CurrentHandler:  "调度主管-李四",
		CurrentRole:     models.RoleDispatcher,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, 2),
		IsNearDue:       true,
		ExceptionReason: "系统中驾驶证状态与交通部平台数据不一致，需人工核实",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "异常标记",
		LastOperator:    "调度主管-李四",
		LastActionAt:    &now,
	}
	DB.Create(&r5)
	addAuditLog(r5.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -4))
	addAuditLog(r5.ID, models.AuditException, "标记状态冲突", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "调度主管-李四", "状态冲突", "系统数据与交通部平台不一致", now)
	DB.Create(&models.StatusHistory{ReviewID: r5.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -4)})
	DB.Create(&models.Correction{
		ReviewID: r5.ID, Content: "核实驾驶证状态，与交通部平台数据对齐", ExceptionType: "状态冲突",
		InitiatedBy: "调度主管-李四", InitiatedRole: models.RoleDispatcher,
		ReturnTo: "客服专员-张三", ReturnRole: models.RoleCustomerService,
		IsResolved: false,
		Remark:     "请联系司机核实并提供最新证明",
		CreatedAt:  now,
	})

	r6 := models.DriverReview{
		ReviewNo:       fmt.Sprintf("DR%s006", now.Format("20060102")),
		DriverID:       "DRV006",
		DriverName:     "临期司机-周海涛",
		Phone:          "13800138006",
		IDCardNo:       "110101198506066789",
		VehiclePlate:   "京F67890",
		Status:         models.StatusPending,
		Exception:      models.ExceptionNone,
		LicenseStatus:  "临期提醒",
		DispatchLimit:  "未核验",
		CurrentHandler: "调度主管-李四",
		CurrentRole:    models.RoleDispatcher,
		SubmittedAt:    &now,
		DueDate:        now.AddDate(0, 0, 2),
		IsNearDue:      true,
		CreatedBy:      "客服专员-张三",
		CreatedRole:    models.RoleCustomerService,
		LastAction:     "提交审核单",
		LastOperator:   "客服专员-张三",
		LastActionAt:   &now,
	}
	DB.Create(&r6)
	addAuditLog(r6.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交，临期预警", now)
	DB.Create(&models.StatusHistory{ReviewID: r6.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now})

	r7 := models.DriverReview{
		ReviewNo:       fmt.Sprintf("DR%s007", now.Format("20060102")),
		DriverID:       "DRV007",
		DriverName:     "审核通过司机-吴建华",
		Phone:          "13800138007",
		IDCardNo:       "110101197807077890",
		VehiclePlate:   "京G78901",
		Status:         models.StatusApproved,
		Exception:      models.ExceptionNone,
		LicenseStatus:  "已通过",
		DispatchLimit:  "无限制",
		CurrentHandler: "运营经理-王五",
		CurrentRole:    models.RoleOperations,
		SubmittedAt:    &now,
		VerifiedAt:     &now,
		DueDate:        now.AddDate(0, 0, 10),
		CreatedBy:      "客服专员-张三",
		CreatedRole:    models.RoleCustomerService,
		LastAction:     "核验通过",
		LastOperator:   "调度主管-李四",
		LastActionAt:   &now,
	}
	DB.Create(&r7)
	addAuditLog(r7.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -2))
	addAuditLog(r7.ID, models.AuditApprove, "核验通过，流转运营经理", "调度主管-李四", models.RoleDispatcher,
		"待审核", "审核通过", "调度主管-李四", "运营经理-王五", "正常", "证照齐全，核验通过", now)
	DB.Create(&models.StatusHistory{ReviewID: r7.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -2)})
	DB.Create(&models.StatusHistory{ReviewID: r7.ID, FromStatus: models.StatusPending, ToStatus: models.StatusApproved, Operator: "调度主管-李四", OperatorRole: models.RoleDispatcher, Remark: "核验通过", CreatedAt: now})
	DB.Create(&models.Evidence{
		ReviewID: r7.ID, EvidenceType: "驾驶证", FileName: "driver_license_007.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -2),
	})
	DB.Create(&models.Evidence{
		ReviewID: r7.ID, EvidenceType: "道路运输证", FileName: "road_transport_007.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -2),
	})
	DB.Create(&models.Evidence{
		ReviewID: r7.ID, EvidenceType: "从业资格证", FileName: "qualification_007.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -2),
	})

	r8 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s008", now.Format("20060102")),
		DriverID:        "DRV008",
		DriverName:      "补正完成待重提-郑小龙",
		Phone:           "13800138008",
		IDCardNo:        "110101199208088901",
		VehiclePlate:    "京H89012",
		Status:          models.StatusPending,
		Exception:       models.ExceptionReturned,
		LicenseStatus:   "待复核",
		DispatchLimit:   "临时限制",
		CurrentHandler:  "客服专员-张三",
		CurrentRole:     models.RoleCustomerService,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, 5),
		ExceptionReason: "曾因道路运输证过期退回，现已补办",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "补正完成",
		LastOperator:    "客服专员-张三",
		LastActionAt:    &now,
	}
	DB.Create(&r8)
	addAuditLog(r8.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -10))
	addAuditLog(r8.ID, models.AuditReturn, "退回补正：道路运输证过期", "调度主管-李四", models.RoleDispatcher,
		"待审核", "待审核", "调度主管-李四", "客服专员-张三", "退回补正", "道路运输证已过期，需补办", now.AddDate(0, 0, -7))
	addAuditLog(r8.ID, models.AuditCorrection, "补正处理：已补办道路运输证", "客服专员-张三", models.RoleCustomerService,
		"待审核", "待审核", "客服专员-张三", "客服专员-张三", "退回补正", "已补办新证，待重新提交", now)
	DB.Create(&models.StatusHistory{ReviewID: r8.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -10)})
	DB.Create(&models.StatusHistory{ReviewID: r8.ID, FromStatus: models.StatusPending, ToStatus: models.StatusPending, Operator: "调度主管-李四", OperatorRole: models.RoleDispatcher, Remark: "退回补正：道路运输证过期", CreatedAt: now.AddDate(0, 0, -7)})
	correction8 := models.Correction{
		ReviewID: r8.ID, Content: "道路运输证过期，请补办后重新提交", ExceptionType: "退回补正",
		InitiatedBy: "调度主管-李四", InitiatedRole: models.RoleDispatcher,
		ReturnTo: "客服专员-张三", ReturnRole: models.RoleCustomerService,
		IsResolved:    true,
		ResolvedBy:    "客服专员-张三",
		ResolveRemark: "已补办新的道路运输证，有效期至2027年",
		Remark:        "原证已过期3天",
		CreatedAt:     now.AddDate(0, 0, -7),
	}
	nowPtr := now
	correction8.ResolvedAt = &nowPtr
	DB.Create(&correction8)
	DB.Create(&models.Evidence{
		ReviewID: r8.ID, EvidenceType: "驾驶证", FileName: "driver_license_008.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -10),
	})
	DB.Create(&models.Evidence{
		ReviewID: r8.ID, EvidenceType: "道路运输证（旧）", FileName: "road_transport_008_old.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService,
		Remark: "过期证件", CreatedAt: now.AddDate(0, 0, -10),
	})
	DB.Create(&models.Evidence{
		ReviewID: r8.ID, EvidenceType: "道路运输证（新）", FileName: "road_transport_008_new.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService,
		Remark: "补办的新证件，有效期至2027年", CreatedAt: now,
	})

	r9 := models.DriverReview{
		ReviewNo:        fmt.Sprintf("DR%s009", now.Format("20060102")),
		DriverID:        "DRV009",
		DriverName:      "运营退回补正-黄伟明",
		Phone:           "13800138009",
		IDCardNo:        "110101198709099012",
		VehiclePlate:    "京J90123",
		Status:          models.StatusPending,
		Exception:       models.ExceptionReturned,
		LicenseStatus:   "待复核",
		DispatchLimit:   "临时限制",
		CurrentHandler:  "客服专员-张三",
		CurrentRole:     models.RoleCustomerService,
		SubmittedAt:     &now,
		DueDate:         now.AddDate(0, 0, 4),
		ExceptionReason: "运营复核发现从业资格证有效期填写错误，需重新核实",
		CreatedBy:       "客服专员-张三",
		CreatedRole:     models.RoleCustomerService,
		LastAction:      "复核退回补正",
		LastOperator:    "运营经理-王五",
		LastActionAt:    &now,
	}
	DB.Create(&r9)
	addAuditLog(r9.ID, models.AuditSubmit, "客服提交司机审核单", "客服专员-张三", models.RoleCustomerService,
		"", "待审核", "", "调度主管-李四", "正常", "初次提交", now.AddDate(0, 0, -12))
	addAuditLog(r9.ID, models.AuditApprove, "核验通过，流转运营经理", "调度主管-李四", models.RoleDispatcher,
		"待审核", "审核通过", "调度主管-李四", "运营经理-王五", "正常", "证照齐全，核验通过", now.AddDate(0, 0, -5))
	addAuditLog(r9.ID, models.AuditReturn, "复核阶段退回补正：从业资格证有效期填写错误", "运营经理-王五", models.RoleOperations,
		"审核通过", "待审核", "运营经理-王五", "客服专员-张三", "退回补正", "请重新核实从业资格证有效期并提交正确证明", now)
	DB.Create(&models.StatusHistory{ReviewID: r9.ID, ToStatus: models.StatusPending, Operator: "客服专员-张三", OperatorRole: models.RoleCustomerService, Remark: "提交审核单", CreatedAt: now.AddDate(0, 0, -12)})
	DB.Create(&models.StatusHistory{ReviewID: r9.ID, FromStatus: models.StatusPending, ToStatus: models.StatusApproved, Operator: "调度主管-李四", OperatorRole: models.RoleDispatcher, Remark: "核验通过", CreatedAt: now.AddDate(0, 0, -5)})
	DB.Create(&models.StatusHistory{ReviewID: r9.ID, FromStatus: models.StatusApproved, ToStatus: models.StatusPending, Operator: "运营经理-王五", OperatorRole: models.RoleOperations, Remark: "复核退回补正：从业资格证有效期填写错误", CreatedAt: now})
	correction9 := models.Correction{
		ReviewID: r9.ID, Content: "重新核实从业资格证有效期，提交正确的证件扫描件", ExceptionType: "退回补正",
		InitiatedBy: "运营经理-王五", InitiatedRole: models.RoleOperations,
		ReturnTo: "客服专员-张三", ReturnRole: models.RoleCustomerService,
		IsResolved:    true,
		ResolvedBy:    "客服专员-张三",
		ResolveRemark: "已重新核实并上传正确的从业资格证，有效期至2026年12月",
		Remark:        "原证件有效期录入错误，正确应为2026年12月",
		CreatedAt:     now.AddDate(0, 0, -2),
	}
	nowPtr9 := now
	correction9.ResolvedAt = &nowPtr9
	DB.Create(&correction9)
	DB.Create(&models.Evidence{
		ReviewID: r9.ID, EvidenceType: "驾驶证", FileName: "driver_license_009.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -12),
	})
	DB.Create(&models.Evidence{
		ReviewID: r9.ID, EvidenceType: "道路运输证", FileName: "road_transport_009.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -12),
	})
	DB.Create(&models.Evidence{
		ReviewID: r9.ID, EvidenceType: "从业资格证（原）", FileName: "qualification_009_old.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService,
		Remark: "原提交证件，有效期录入错误", CreatedAt: now.AddDate(0, 0, -12),
	})
	DB.Create(&models.Evidence{
		ReviewID: r9.ID, EvidenceType: "从业资格证（新）", FileName: "qualification_009_new.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService,
		Remark: "重新上传的正确证件，有效期至2026年12月", CreatedAt: now,
	})

	DB.Create(&models.Evidence{
		ReviewID: r1.ID, EvidenceType: "驾驶证", FileName: "driver_license_001.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -3),
	})
	DB.Create(&models.Evidence{
		ReviewID: r1.ID, EvidenceType: "道路运输证", FileName: "road_transport_001.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -3),
	})
	DB.Create(&models.Evidence{
		ReviewID: r1.ID, EvidenceType: "从业资格证", FileName: "qualification_001.jpg",
		UploadedBy: "客服专员-张三", UploadedRole: models.RoleCustomerService, CreatedAt: now.AddDate(0, 0, -3),
	})

	log.Println("Database seeded successfully with 9 reviews, full correction workflow")
}
