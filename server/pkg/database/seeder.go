package database

import (
	"fmt"
	"math/rand"
	"time"
	"trae-123/server/config"
	"trae-123/server/pkg/models"
)

func seedDeviationOrders() error {
	users := []models.User{}
	if err := DB.Find(&users).Error; err != nil {
		return err
	}

	userMap := make(map[string]models.User)
	for _, u := range users {
		userMap[u.Role] = u
	}

	tradingUser := userMap[config.RoleTradingSpecialist]
	riskUser := userMap[config.RoleRiskManager]
	accountUser := userMap[config.RoleAccountManager]

	now := time.Now()

	statuses := []string{config.StatusPending, config.StatusAccepted, config.StatusApproved}
	recordTypes := []string{
		config.RecordTypeNormal,
		config.RecordTypeMissing,
		config.RecordTypeOverdue,
		config.RecordTypeReturned,
		config.RecordTypeStatusConflict,
	}
	warningLevels := []string{config.WarningLevelHigh, config.WarningLevelMedium, config.WarningLevelLow}
	customers := []string{"华东制造有限公司", "华南科技集团", "华北化工股份", "华西能源有限公司", "华中电子科技", "沿海钢铁集团", "内陆纺织有限公司", "滨江重工集团", "山区矿业股份", "平原电力有限公司"}
	titles := []string{
		"2026年5月用电量偏差处理",
		"2026年5月峰期用电偏差",
		"2026年5月谷期用电偏差",
		"2026年5月合同电量偏差",
		"2026年5月超用电量偏差",
		"2026年5月欠用电量偏差",
		"2026年5月临时用电偏差",
		"2026年5月季节用电偏差",
		"2026年5月设备检修偏差",
		"2026年5月产能调整偏差",
	}

	responsibles := []models.User{tradingUser, riskUser, accountUser}

	for i := 1; i <= 20; i++ {
		customerIdx := (i - 1) % len(customers)
		titleIdx := (i - 1) % len(titles)
		statusIdx := (i - 1) % len(statuses)
		recordTypeIdx := (i - 1) % len(recordTypes)
		warningIdx := (i - 1) % len(warningLevels)
		responsibleIdx := (i - 1) % len(responsibles)
		responsible := responsibles[responsibleIdx]

		dueDate := now.AddDate(0, 0, rand.Intn(15)-5)
		order := models.DeviationOrder{
			OrderNo:           generateOrderNo(i),
			Title:             titles[titleIdx],
			CustomerName:      customers[customerIdx],
			DeviationAmount:   float64(rand.Intn(50000) + 10000),
			DeviationRate:     float64(rand.Intn(30)+5) / 100,
			RecordType:        recordTypes[recordTypeIdx],
			Status:            statuses[statusIdx],
			WarningLevel:      warningLevels[warningIdx],
			ResponsibleID:     responsible.ID,
			ResponsibleName:   responsible.Name,
			DueDate:           dueDate,
			ProcessingOpinion: "请核查用电数据，确认偏差原因",
			AuditRemark:       "",
			FailureReason:     "",
			CreatedAt:         now.AddDate(0, 0, -rand.Intn(10)),
			UpdatedAt:         now,
		}

		if order.Status == config.StatusApproved {
			order.AuditRemark = "经核查，偏差原因属实。客户因生产线扩产及季节性用电增加导致用电量上升，处理方案合理，补偿金额计算准确，同意归档。"
		}
		if order.RecordType == config.RecordTypeMissing {
			order.FailureReason = "缺少客户用电确认单及峰谷期用电明细表，需客户经理联系客户补充材料后再处理。"
		}
		if order.RecordType == config.RecordTypeReturned {
			order.FailureReason = "偏差金额计算有误，公式使用错误；且用电数据来源不明确，需重新核对计算方法和数据来源。"
		}
		if order.RecordType == config.RecordTypeOverdue {
			order.FailureReason = "客户确认材料延迟提交，导致处理流程超期。已督促客户经理加快跟进。"
		}
		if order.RecordType == config.RecordTypeStatusConflict {
			order.FailureReason = "系统状态与人工记录不一致，存在状态冲突，需人工介入核查处理轨迹。"
		}

		if err := DB.Create(&order).Error; err != nil {
			return err
		}

		if err := seedRelatedData(order, tradingUser, riskUser); err != nil {
			return err
		}
	}

	return nil
}

func seedRelatedData(order models.DeviationOrder, tradingUser, riskUser models.User) error {

	attachments := []models.DeviationAttachment{
		{
			OrderID:    order.ID,
			FileName:   "偏差分析报告.pdf",
			FileType:   "application/pdf",
			FileSize:   1024 * 1024,
			FileURL:    "/attachments/" + order.OrderNo + "/report.pdf",
			UploaderID: tradingUser.ID,
			UploadedAt: order.CreatedAt,
		},
		{
			OrderID:    order.ID,
			FileName:   "用电明细数据.xlsx",
			FileType:   "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			FileSize:   512 * 1024,
			FileURL:    "/attachments/" + order.OrderNo + "/usage_detail.xlsx",
			UploaderID: tradingUser.ID,
			UploadedAt: order.CreatedAt.AddDate(0, 0, 1),
		},
		{
			OrderID:    order.ID,
			FileName:   "客户确认函扫描件.jpg",
			FileType:   "image/jpeg",
			FileSize:   2 * 1024 * 1024,
			FileURL:    "/attachments/" + order.OrderNo + "/confirmation.jpg",
			UploaderID: tradingUser.ID,
			UploadedAt: order.CreatedAt.AddDate(0, 0, 2),
		},
	}
	for _, att := range attachments {
		if err := DB.Create(&att).Error; err != nil {
			return err
		}
	}

	if order.Status != config.StatusPending {
		trajectory1 := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   tradingUser.ID,
			OperatorName: tradingUser.Name,
			Action:       "接单",
			FromStatus:   config.StatusPending,
			ToStatus:     config.StatusAccepted,
			Remark:       "已接单，开始核查用电偏差数据",
			OperatedAt:   order.CreatedAt.AddDate(0, 0, 1),
		}
		if err := DB.Create(&trajectory1).Error; err != nil {
			return err
		}

		trajectory2 := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   tradingUser.ID,
			OperatorName: tradingUser.Name,
			Action:       "提交处理意见",
			FromStatus:   config.StatusAccepted,
			ToStatus:     config.StatusAccepted,
			Remark:       order.ProcessingOpinion,
			OperatedAt:   order.CreatedAt.AddDate(0, 0, 2),
		}
		if err := DB.Create(&trajectory2).Error; err != nil {
			return err
		}
	}

	if order.Status == config.StatusApproved {
		trajectory3 := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   riskUser.ID,
			OperatorName: riskUser.Name,
			Action:       "验收通过",
			FromStatus:   config.StatusAccepted,
			ToStatus:     config.StatusApproved,
			Remark:       "偏差原因已核实，处理方案合理，同意归档",
			OperatedAt:   order.CreatedAt.AddDate(0, 0, 4),
		}
		if err := DB.Create(&trajectory3).Error; err != nil {
			return err
		}
	}

	if order.RecordType == config.RecordTypeReturned {
		trajectory := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   riskUser.ID,
			OperatorName: riskUser.Name,
			Action:       "退回补正",
			FromStatus:   config.StatusAccepted,
			ToStatus:     config.StatusAccepted,
			Remark:       "数据计算有误，请重新核对后再提交",
			OperatedAt:   order.CreatedAt.AddDate(0, 0, 3),
		}
		if err := DB.Create(&trajectory).Error; err != nil {
			return err
		}
	}

	warnings := []models.DeviationWarning{
		{
			OrderID:     order.ID,
			WarningType: "用电偏差预警",
			Content:     order.CustomerName + "用电量偏差超过" + floatToString(order.DeviationRate*100) + "%，已超出合同约定范围",
			Level:       order.WarningLevel,
			EvidenceURL: "/evidence/warning/" + order.OrderNo + "/deviation",
			CreatedAt:   order.CreatedAt,
		},
		{
			OrderID:     order.ID,
			WarningType: "峰期用电预警",
			Content:     "峰期用电偏差率达" + floatToString(order.DeviationRate*120) + "%，可能导致额外费用",
			Level:       order.WarningLevel,
			EvidenceURL: "/evidence/warning/" + order.OrderNo + "/peak",
			CreatedAt:   order.CreatedAt.AddDate(0, 0, 1),
		},
		{
			OrderID:     order.ID,
			WarningType: "补偿金额预警",
			Content:     "预计补偿金额约" + floatToString(order.DeviationAmount*0.1) + "元，请提前准备",
			Level:       getLowerWarningLevel(order.WarningLevel),
			EvidenceURL: "/evidence/warning/" + order.OrderNo + "/compensation",
			CreatedAt:   order.CreatedAt.AddDate(0, 0, 2),
		},
	}
	for _, w := range warnings {
		if err := DB.Create(&w).Error; err != nil {
			return err
		}
	}

	reviews := []models.ElectricityReview{
		{
			OrderID:       order.ID,
			CustomerName:  order.CustomerName,
			ReviewMonth:   "2026-05",
			ActualUsage:   100000 + float64(rand.Intn(50000)),
			ForecastUsage: 100000 + float64(rand.Intn(30000)),
			Deviation:     order.DeviationAmount,
			Analysis:      "本月受产能调整和设备检修影响，实际用电量较预测有较大偏差。主要原因为：1) 生产线扩产导致新增用电设备；2) 夏季空调用电提前启动；3) 部分设备检修延后至本月",
			EvidenceURL:   "/evidence/review/" + order.OrderNo + "/202605",
			CreatedAt:     order.CreatedAt,
		},
		{
			OrderID:       order.ID,
			CustomerName:  order.CustomerName,
			ReviewMonth:   "2026-04",
			ActualUsage:   95000 + float64(rand.Intn(30000)),
			ForecastUsage: 100000 + float64(rand.Intn(20000)),
			Deviation:     order.DeviationAmount * 0.6,
			Analysis:      "4月用电偏差主要受季节性因素影响，整体在合理范围内",
			EvidenceURL:   "/evidence/review/" + order.OrderNo + "/202604",
			CreatedAt:     order.CreatedAt.AddDate(0, 0, -30),
		},
	}
	for _, r := range reviews {
		if err := DB.Create(&r).Error; err != nil {
			return err
		}
	}

	compensation := models.CompensationConfirmation{
		OrderID:            order.ID,
		CustomerName:       order.CustomerName,
		CompensationAmount: order.DeviationAmount * 0.1,
		ConfirmationStatus: getCompensationStatus(order.Status),
		EvidenceURL:        "/evidence/compensation/" + order.OrderNo,
		CreatedAt:          order.CreatedAt,
	}
	if order.Status == config.StatusApproved {
		confirmedAt := order.CreatedAt.AddDate(0, 0, 5)
		compensation.ConfirmedAt = &confirmedAt
	}
	if err := DB.Create(&compensation).Error; err != nil {
		return err
	}

	if order.RecordType == config.RecordTypeMissing {
		exceptionLog := models.ExceptionLog{
			OrderID:    order.ID,
			LogType:    "材料缺失",
			Content:    "缺少客户用电确认单，已通知客户经理补充材料",
			OperatorID: riskUser.ID,
			CreatedAt:  order.CreatedAt.AddDate(0, 0, 2),
		}
		if err := DB.Create(&exceptionLog).Error; err != nil {
			return err
		}
	}

	if order.RecordType == config.RecordTypeOverdue {
		exceptionLog := models.ExceptionLog{
			OrderID:    order.ID,
			LogType:    "处理逾期",
			Content:    "订单处理已逾期，请尽快处理",
			OperatorID: riskUser.ID,
			CreatedAt:  order.UpdatedAt,
		}
		if err := DB.Create(&exceptionLog).Error; err != nil {
			return err
		}
	}

	if order.RecordType == config.RecordTypeStatusConflict {
		logs := []models.ExceptionLog{
			{
				OrderID:    order.ID,
				LogType:    "状态冲突",
				Content:    "系统检测到状态更新冲突，请核查处理轨迹",
				OperatorID: riskUser.ID,
				CreatedAt:  order.CreatedAt.AddDate(0, 0, 3),
			},
			{
				OrderID:    order.ID,
				LogType:    "数据不一致",
				Content:    "订单状态与处理轨迹记录存在不一致",
				OperatorID: riskUser.ID,
				CreatedAt:  order.CreatedAt.AddDate(0, 0, 4),
			},
		}
		for _, log := range logs {
			if err := DB.Create(&log).Error; err != nil {
				return err
			}
		}
	}

	return nil
}

func getLowerWarningLevel(level string) string {
	switch level {
	case config.WarningLevelHigh:
		return config.WarningLevelMedium
	case config.WarningLevelMedium:
		return config.WarningLevelLow
	default:
		return config.WarningLevelLow
	}
}

func getCompensationStatus(orderStatus string) string {
	switch orderStatus {
	case config.StatusApproved:
		return "已确认"
	case config.StatusAccepted:
		return "待确认"
	default:
		return "待确认"
	}
}

func generateOrderNo(idx int) string {
	return "DEV-202605-" + padZero(idx, 4)
}

func padZero(num, length int) string {
	result := ""
	for i := length - 1; i >= 0; i-- {
		digit := num / pow10(i) % 10
		result += string(rune('0' + digit))
	}
	return result
}

func pow10(n int) int {
	result := 1
	for i := 0; i < n; i++ {
		result *= 10
	}
	return result
}

func floatToString(f float64) string {
	return fmt.Sprintf("%.1f", f)
}

func seedBatchOperations() error {
	users := []models.User{}
	if err := DB.Find(&users).Error; err != nil {
		return err
	}

	userMap := make(map[string]models.User)
	for _, u := range users {
		userMap[u.Role] = u
	}

	tradingUser := userMap[config.RoleTradingSpecialist]
	riskUser := userMap[config.RoleRiskManager]

	var orders []models.DeviationOrder
	DB.Order("id ASC").Limit(12).Find(&orders)

	if len(orders) < 8 {
		return nil
	}

	batch1 := models.BatchOperation{
		BatchNo:      "BATCH-20260619-001",
		OperatorID:   tradingUser.ID,
		OperatorName: tradingUser.Name,
		Action:       "批量接单",
		TotalCount:   5,
		SuccessCount: 4,
		FailCount:    1,
		CreatedAt:    orders[0].CreatedAt.AddDate(0, 0, 1),
	}
	if err := DB.Create(&batch1).Error; err != nil {
		return err
	}

	for i := 0; i < 4; i++ {
		order := orders[i]
		result := models.BatchResult{
			BatchID:     batch1.ID,
			OrderID:     order.ID,
			OrderNo:     order.OrderNo,
			Success:     true,
			ProcessedAt: batch1.CreatedAt,
		}
		if err := DB.Create(&result).Error; err != nil {
			return err
		}

		DB.Model(&order).Update("batch_id", batch1.ID)

		trajectory := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   tradingUser.ID,
			OperatorName: tradingUser.Name,
			Action:       "批量接单",
			FromStatus:   config.StatusPending,
			ToStatus:     config.StatusAccepted,
			Remark:       "通过批次 BATCH-20260619-001 批量接单",
			OperatedAt:   batch1.CreatedAt,
		}
		if err := DB.Create(&trajectory).Error; err != nil {
			return err
		}
	}

	failOrder := orders[4]
	failResult := models.BatchResult{
		BatchID:      batch1.ID,
		OrderID:      failOrder.ID,
		OrderNo:      failOrder.OrderNo,
		Success:      false,
		ErrorMessage: "订单状态异常，当前状态不支持接单操作",
		ProcessedAt:  batch1.CreatedAt,
	}
	if err := DB.Create(&failResult).Error; err != nil {
		return err
	}

	DB.Model(&failOrder).Updates(map[string]interface{}{
		"batch_id":       batch1.ID,
		"failure_reason": "批次 BATCH-20260619-001 批量接单失败：订单状态异常，当前状态不支持接单操作。需先核查订单状态后手动处理。",
	})

	batch2 := models.BatchOperation{
		BatchNo:      "BATCH-20260619-002",
		OperatorID:   riskUser.ID,
		OperatorName: riskUser.Name,
		Action:       "批量验收通过",
		TotalCount:   4,
		SuccessCount: 3,
		FailCount:    1,
		CreatedAt:    orders[5].CreatedAt.AddDate(0, 0, 5),
	}
	if err := DB.Create(&batch2).Error; err != nil {
		return err
	}

	for i := 5; i < 8; i++ {
		order := orders[i]
		result := models.BatchResult{
			BatchID:     batch2.ID,
			OrderID:     order.ID,
			OrderNo:     order.OrderNo,
			Success:     true,
			ProcessedAt: batch2.CreatedAt,
		}
		if err := DB.Create(&result).Error; err != nil {
			return err
		}

		DB.Model(&order).Updates(map[string]interface{}{
			"batch_id":     batch2.ID,
			"status":       config.StatusApproved,
			"audit_remark": "通过批次 BATCH-20260619-002 批量验收通过。经核查，偏差原因属实，处理方案合理，补偿金额计算准确，同意归档。",
		})

		trajectory := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   riskUser.ID,
			OperatorName: riskUser.Name,
			Action:       "批量验收通过",
			FromStatus:   config.StatusAccepted,
			ToStatus:     config.StatusApproved,
			Remark:       "通过批次 BATCH-20260619-002 批量验收通过",
			OperatedAt:   batch2.CreatedAt,
		}
		if err := DB.Create(&trajectory).Error; err != nil {
			return err
		}
	}

	failOrder2 := orders[8]
	failResult2 := models.BatchResult{
		BatchID:      batch2.ID,
		OrderID:      failOrder2.ID,
		OrderNo:      failOrder2.OrderNo,
		Success:      false,
		ErrorMessage: "缺少审计所需的关键材料，无法通过验收",
		ProcessedAt:  batch2.CreatedAt,
	}
	if err := DB.Create(&failResult2).Error; err != nil {
		return err
	}

	DB.Model(&failOrder2).Updates(map[string]interface{}{
		"batch_id":       batch2.ID,
		"failure_reason": "批次 BATCH-20260619-002 批量验收失败：缺少审计所需的关键材料（客户确认函、用电明细原始数据），无法通过验收。请补充材料后重新提交。",
		"audit_remark":   "批量审核不通过：材料不齐全，需补充客户用电确认单及原始用电明细数据。建议客户经理在2个工作日内联系客户完成材料补充。",
	})

	if len(orders) >= 12 {
		batch3 := models.BatchOperation{
			BatchNo:      "BATCH-20260619-003",
			OperatorID:   tradingUser.ID,
			OperatorName: tradingUser.Name,
			Action:       "批量反馈",
			TotalCount:   3,
			SuccessCount: 2,
			FailCount:    1,
			CreatedAt:    orders[9].CreatedAt.AddDate(0, 0, 3),
		}
		if err := DB.Create(&batch3).Error; err != nil {
			return err
		}

		for i := 9; i < 11; i++ {
			order := orders[i]
			result := models.BatchResult{
				BatchID:     batch3.ID,
				OrderID:     order.ID,
				OrderNo:     order.OrderNo,
				Success:     true,
				ProcessedAt: batch3.CreatedAt,
			}
			if err := DB.Create(&result).Error; err != nil {
				return err
			}

			opinion := fmt.Sprintf("通过批次 %s 批量反馈：已核查用电数据，偏差原因属实。建议按合同约定的10%%比例进行补偿，已与客户经理确认客户接受该方案。", batch3.BatchNo)
			DB.Model(&order).Updates(map[string]interface{}{
				"batch_id":          batch3.ID,
				"processing_opinion": opinion,
			})

			trajectory := models.ProcessingTrajectory{
				OrderID:      order.ID,
				OperatorID:   tradingUser.ID,
				OperatorName: tradingUser.Name,
				Action:       "批量反馈",
				FromStatus:   order.Status,
				ToStatus:     order.Status,
				Remark:       fmt.Sprintf("通过批次 %s 批量提交反馈意见", batch3.BatchNo),
				OperatedAt:   batch3.CreatedAt,
			}
			if err := DB.Create(&trajectory).Error; err != nil {
				return err
			}
		}

		failOrder3 := orders[11]
		failResult3 := models.BatchResult{
			BatchID:      batch3.ID,
			OrderID:      failOrder3.ID,
			OrderNo:      failOrder3.OrderNo,
			Success:      false,
			ErrorMessage: "订单当前为退回补正状态，需完成补正后方可提交反馈",
			ProcessedAt:  batch3.CreatedAt,
		}
		if err := DB.Create(&failResult3).Error; err != nil {
			return err
		}

		oldReason := ""
		if failOrder3.FailureReason != "" {
			oldReason = failOrder3.FailureReason + "；"
		}
		DB.Model(&failOrder3).Updates(map[string]interface{}{
			"batch_id":       batch3.ID,
			"failure_reason": fmt.Sprintf("%s批次 %s 批量反馈失败：订单当前为退回补正状态，需完成补正后方可提交反馈。请先处理退回补正要求。", oldReason, batch3.BatchNo),
			"audit_remark":   "批量反馈失败：该订单存在待处理的退回补正要求，请先修正数据计算问题，补充完整用电明细后再提交。",
		})
	}

	return nil
}
