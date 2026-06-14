package database

import (
	"fmt"
	"instrument-maintenance/internal/models"
	"time"

	"gorm.io/gorm"
)

func SeedData() error {
	var userCount int64
	DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return nil
	}

	users := []models.User{
		{Username: "admin", Name: "系统管理员", Role: models.RoleAdmin, Email: "admin@example.com", Phone: "13800000000"},
		{Username: "sampler1", Name: "张采样", Role: models.RoleSampler, Email: "sampler1@example.com", Phone: "13800000001"},
		{Username: "sampler2", Name: "李采样", Role: models.RoleSampler, Email: "sampler2@example.com", Phone: "13800000002"},
		{Username: "supervisor1", Name: "王主管", Role: models.RoleInspectionSupervisor, Email: "supervisor1@example.com", Phone: "13800000003"},
		{Username: "supervisor2", Name: "赵主管", Role: models.RoleInspectionSupervisor, Email: "supervisor2@example.com", Phone: "13800000004"},
		{Username: "manager1", Name: "陈经理", Role: models.RoleProjectManager, Email: "manager1@example.com", Phone: "13800000005"},
		{Username: "manager2", Name: "刘经理", Role: models.RoleProjectManager, Email: "manager2@example.com", Phone: "13800000006"},
	}
	for i := range users {
		if err := DB.Create(&users[i]).Error; err != nil {
			return err
		}
	}

	instruments := []models.Instrument{
		{InstrumentNo: "INS-001", Name: "气相色谱仪", Model: "GC-2010", Manufacturer: "岛津", Department: "分析一部", Status: "active"},
		{InstrumentNo: "INS-002", Name: "液相色谱仪", Model: "LC-20A", Manufacturer: "岛津", Department: "分析一部", Status: "active"},
		{InstrumentNo: "INS-003", Name: "原子吸收分光光度计", Model: "AA-7000", Manufacturer: "岛津", Department: "分析二部", Status: "active"},
		{InstrumentNo: "INS-004", Name: "紫外可见分光光度计", Model: "UV-2600", Manufacturer: "岛津", Department: "分析二部", Status: "active"},
		{InstrumentNo: "INS-005", Name: "pH计", Model: "FE28", Manufacturer: "梅特勒", Department: "分析三部", Status: "active"},
		{InstrumentNo: "INS-006", Name: "电子天平", Model: "ME204E", Manufacturer: "梅特勒", Department: "分析三部", Status: "active"},
		{InstrumentNo: "INS-007", Name: "总有机碳分析仪", Model: "TOC-L", Manufacturer: "岛津", Department: "分析一部", Status: "maintenance"},
		{InstrumentNo: "INS-008", Name: "离子色谱仪", Model: "ICS-600", Manufacturer: "赛默飞", Department: "分析二部", Status: "active"},
	}
	now := time.Now()
	for i := range instruments {
		dueDate := now.AddDate(0, 6, 0)
		instruments[i].CalibrationDue = &dueDate
		if err := DB.Create(&instruments[i]).Error; err != nil {
			return err
		}
	}

	pastDue := now.AddDate(0, -1, 0)
	orders := []models.MaintenanceOrder{
		{
			OrderNo:     "MO-2025-001",
			InstrumentID: instruments[0].ID,
			Title:       "气相色谱仪季度维护",
			Description: "季度例行维护保养，更换进样口衬管，检查色谱柱",
			Status:      models.StatusPendingAssignment,
			CurrentPhase: models.PhaseInstrumentMaintenance,
			Priority:    "high",
			Source:      "manual",
		},
		{
			OrderNo:     "MO-2025-002",
			InstrumentID: instruments[1].ID,
			Title:       "液相色谱仪校准确认",
			Description: "年度校准确认，检查泵流量精度、检测器线性",
			Status:      models.StatusInProgress,
			CurrentPhase: models.PhaseInstrumentMaintenance,
			Priority:    "normal",
			SamplerID:   &users[1].ID,
			AssigneeID:  &users[1].ID,
			Source:      "manual",
		},
		{
			OrderNo:     "MO-2025-003",
			InstrumentID: instruments[2].ID,
			Title:       "原子吸收分光光度计停用解除",
			Description: "仪器停用后重新启用，需确认各项性能指标",
			Status:      models.StatusUnderReview,
			CurrentPhase: models.PhaseCalibrationVerify,
			Priority:    "high",
			SamplerID:   &users[1].ID,
			SupervisorID: &users[3].ID,
			AssigneeID:  &users[3].ID,
			Source:      "manual",
			DueDate:     &pastDue,
		},
		{
			OrderNo:     "MO-2025-004",
			InstrumentID: instruments[3].ID,
			Title:       "紫外可见分光光度计年度维护",
			Description: "年度维护保养，更换光源灯，校准波长准确度",
			Status:      models.StatusClosed,
			CurrentPhase: models.PhaseDecommissionRelease,
			Priority:    "normal",
			SamplerID:   &users[2].ID,
			SupervisorID: &users[4].ID,
			ManagerID:   &users[5].ID,
			AssigneeID:  &users[5].ID,
			Source:      "manual",
			CompletedAt: &now,
		},
		{
			OrderNo:     "MO-2025-005",
			InstrumentID: instruments[4].ID,
			Title:       "pH计电极更换",
			Description: "pH电极老化，需更换并重新校准",
			Status:      models.StatusReturned,
			CurrentPhase: models.PhaseInstrumentMaintenance,
			Priority:    "low",
			SamplerID:   &users[1].ID,
			AssigneeID:  &users[1].ID,
			Source:      "manual",
			ReturnReason: "缺少校准证书附件，请补充后重新提交",
			ReturnedFrom: models.PhaseCalibrationVerify,
		},
		{
			OrderNo:     "MO-2025-006",
			InstrumentID: instruments[5].ID,
			Title:       "电子天平期间核查",
			Description: "季度期间核查，使用标准砝码检查称量准确性",
			Status:      models.StatusInProgress,
			CurrentPhase: models.PhaseCalibrationVerify,
			Priority:    "normal",
			SamplerID:   &users[2].ID,
			SupervisorID: &users[3].ID,
			AssigneeID:  &users[3].ID,
			Source:      "manual",
		},
	}
	for i := range orders {
		orders[i].Version = 1
		if err := DB.Create(&orders[i]).Error; err != nil {
			return err
		}
	}

	attachments := []models.Attachment{
		{
			OrderID:    orders[1].ID,
			FileName:   "维护记录单.pdf",
			FileType:   "application/pdf",
			FileSize:   1024000,
			FileURL:    "/attachments/maint-record-001.pdf",
			Phase:      models.PhaseInstrumentMaintenance,
			UploadedBy: users[1].ID,
		},
		{
			OrderID:    orders[3].ID,
			FileName:   "校准证书.pdf",
			FileType:   "application/pdf",
			FileSize:   2048000,
			FileURL:    "/attachments/cal-cert-001.pdf",
			Phase:      models.PhaseCalibrationVerify,
			UploadedBy: users[4].ID,
		},
	}
	for i := range attachments {
		if err := DB.Create(&attachments[i]).Error; err != nil {
			return err
		}
	}

	processingRecords := []models.ProcessingRecord{
		{
			OrderID:    orders[3].ID,
			Phase:      models.PhaseInstrumentMaintenance,
			Action:     "submit",
			OperatorID: users[2].ID,
			FromStatus: models.StatusPendingAssignment,
			ToStatus:   models.StatusInProgress,
			Remark:     "采样员完成仪器维护数据录入",
		},
		{
			OrderID:    orders[3].ID,
			Phase:      models.PhaseCalibrationVerify,
			Action:     "submit",
			OperatorID: users[4].ID,
			FromStatus: models.StatusInProgress,
			ToStatus:   models.StatusUnderReview,
			Remark:     "检测主管完成校准确认",
		},
		{
			OrderID:    orders[3].ID,
			Phase:      models.PhaseDecommissionRelease,
			Action:     "close",
			OperatorID: users[5].ID,
			FromStatus: models.StatusUnderReview,
			ToStatus:   models.StatusClosed,
			Remark:     "项目负责人复核通过，关闭维护单",
		},
	}
	for i := range processingRecords {
		if err := DB.Create(&processingRecords[i]).Error; err != nil {
			return err
		}
	}

	auditLogs := []models.AuditLog{
		{
			OrderID:  orders[3].ID,
			UserID:   users[2].ID,
			Action:   "create_order",
			Details:  "创建仪器维护单 MO-2025-004",
		},
		{
			OrderID:  orders[3].ID,
			UserID:   users[4].ID,
			Action:   "submit_phase",
			Details:  "提交校准确认阶段",
		},
	}
	for i := range auditLogs {
		if err := DB.Create(&auditLogs[i]).Error; err != nil {
			return err
		}
	}

	batchImport := models.BatchImport{
		BatchNo:      fmt.Sprintf("BATCH-%s", now.Format("20060102")+"-001"),
		FileName:     "维护单导入模板.xlsx",
		Source:       "offline_ledger",
		TotalCount:   2,
		SuccessCount: 2,
		FailedCount:  0,
		ImportedBy:   users[0].ID,
		Status:       "completed",
		Remark:       "第一批离线台账导入",
	}
	if err := DB.Create(&batchImport).Error; err != nil {
		return err
	}

	return nil
}

func CreateAuditLog(orderID, userID, action, details, ip string, isException bool, exceptionType string) error {
	log := &models.AuditLog{
		OrderID:       orderID,
		UserID:        userID,
		Action:        action,
		IPAddress:     ip,
		Details:       details,
		IsException:   isException,
		ExceptionType: exceptionType,
	}
	return DB.Create(log).Error
}

func CreateProcessingRecord(orderID string, phase models.MaintenancePhase, action string, operatorID string, fromStatus, toStatus models.OrderStatus, remark string) error {
	record := &models.ProcessingRecord{
		OrderID:    orderID,
		Phase:      phase,
		Action:     action,
		OperatorID: operatorID,
		FromStatus: fromStatus,
		ToStatus:   toStatus,
		Remark:     remark,
	}
	return DB.Create(record).Error
}

func GetUserByID(id string) (*models.User, error) {
	var user models.User
	err := DB.First(&user, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func GetInstrumentByID(id string) (*models.Instrument, error) {
	var instr models.Instrument
	err := DB.First(&instr, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &instr, nil
}

func GetInstrumentByNo(instrumentNo string) (*models.Instrument, error) {
	var instr models.Instrument
	err := DB.First(&instr, "instrument_no = ?", instrumentNo).Error
	if err != nil {
		return nil, err
	}
	return &instr, nil
}

func GetOrderByNo(orderNo string) (*models.MaintenanceOrder, error) {
	var order models.MaintenanceOrder
	err := DB.Where("order_no = ? AND is_deleted = ?", orderNo, false).First(&order).Error
	if err != nil {
		return nil, err
	}
	return &order, nil
}
