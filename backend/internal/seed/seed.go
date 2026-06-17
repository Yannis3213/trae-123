package seed

import (
	"fsc-backend/internal/models"
	"fsc-backend/pkg/database"
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func hashPassword(password string) string {
	hash, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hash)
}

func Seed() {
	db := database.DB

	var userCount int64
	db.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		log.Println("Seed data already exists, skipping...")
		return
	}

	users := []models.User{
		{Username: "baoxiao", Password: hashPassword("123456"), Name: "张专员", Role: models.RoleReimbursementStaff},
		{Username: "kuaiji", Password: hashPassword("123456"), Name: "李会计", Role: models.RoleCostAccountant},
		{Username: "jingli", Password: hashPassword("123456"), Name: "王经理", Role: models.RoleFinanceManager},
	}
	for i := range users {
		db.Create(&users[i])
	}

	batchNo := "BATCH" + time.Now().Format("20060102") + "001"
	batch := models.ImportBatch{
		BatchNo:        batchNo,
		FileName:       "付款申请单_批量导入_202606.xlsx",
		TotalCount:     8,
		SuccessCount:   7,
		FailedCount:    1,
		Status:         models.ImportPartial,
		ImportedBy:     users[0].ID,
		ImportedByName: users[0].Name,
		ImportedAt:     time.Now().Add(-2 * time.Hour),
	}
	db.Create(&batch)

	now := time.Now()
	yesterday := now.AddDate(0, 0, -1)
	pastDue := now.AddDate(0, 0, -10)
	future := now.AddDate(0, 0, 7)

	payments := []models.PaymentApplication{
		{
			ApplicationNo:       "PAY-2026-0001",
			ApplicantName:       "刘明",
			ApplicantDepartment: "销售部",
			PaymentAmount:       125000.00,
			PaymentReason:       "季度供应商货款结算",
			ContractNo:          "HT-2026-S001",
			ContractName:        "办公耗材年度采购合同",
			BankAccount:         "6222021234567890123",
			BankName:            "中国工商银行北京分行",
			PayeeName:           "北京办公用品有限公司",
			Status:              models.StatusPendingAssignment,
			CurrentStage:        models.StagePaymentApplication,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &future,
		},
		{
			ApplicationNo:       "PAY-2026-0002",
			ApplicantName:       "陈华",
			ApplicantDepartment: "市场部",
			PaymentAmount:       86500.00,
			PaymentReason:       "线下推广活动费用",
			ContractNo:          "HT-2026-M003",
			ContractName:        "Q2市场推广服务合同",
			BankAccount:         "6228489876543210987",
			BankName:            "中国建设银行上海分行",
			PayeeName:           "上海文化传媒有限公司",
			Status:              models.StatusPendingAssignment,
			CurrentStage:        models.StagePaymentApplication,
			EvidenceMissing:     true,
			EvidenceMissingDesc: "缺少活动现场照片、缺少增值税专用发票抵扣联",
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &future,
		},
		{
			ApplicationNo:       "PAY-2026-0003",
			ApplicantName:       "赵强",
			ApplicantDepartment: "技术部",
			PaymentAmount:       320000.00,
			PaymentReason:       "服务器设备采购款",
			ContractNo:          "HT-2026-T012",
			ContractName:        "IT基础设施升级采购合同",
			BankAccount:         "6225881122334455667",
			BankName:            "招商银行深圳分行",
			PayeeName:           "深圳华为技术服务有限公司",
			Status:              models.StatusPendingAssignment,
			CurrentStage:        models.StagePaymentApplication,
			IsOverdue:           true,
			ExpectedDate:        &pastDue,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
		},
		{
			ApplicationNo:       "PAY-2026-0004",
			ApplicantName:       "孙丽",
			ApplicantDepartment: "人力资源部",
			PaymentAmount:       45200.00,
			PaymentReason:       "员工培训课程费用",
			ContractNo:          "HT-2026-H008",
			ContractName:        "管理培训服务合同",
			BankAccount:         "6217001122334455778",
			BankName:            "中国建设银行广州分行",
			PayeeName:           "广州智慧教育咨询有限公司",
			Status:              models.StatusTransferred,
			CurrentStage:        models.StageContractMatching,
			NeedRectify:         true,
			RectifyReason:       "合同匹配信息不一致：合同乙方名称与发票抬头不符，需要补正说明",
			AssignedTo:          &users[1].ID,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &yesterday,
		},
		{
			ApplicationNo:       "PAY-2026-0005",
			ApplicantName:       "周杰",
			ApplicantDepartment: "采购部",
			PaymentAmount:       568000.00,
			PaymentReason:       "原材料批量采购",
			ContractNo:          "HT-2026-P020",
			ContractName:        "年度原材料框架采购合同",
			BankAccount:         "6228481122334455889",
			BankName:            "中国农业银行杭州分行",
			PayeeName:           "杭州新材料科技有限公司",
			Status:              models.StatusTransferred,
			CurrentStage:        models.StageContractMatching,
			HasVersionConflict:  true,
			VersionConflictMessage: "系统检测到该合同存在两个付款申请版本：V1.0金额568000元（当前）、V1.1金额582000元（采购部更新），请确认最终版本",
			AssignedTo:          &users[1].ID,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &future,
		},
		{
			ApplicationNo:       "PAY-2026-0006",
			ApplicantName:       "吴敏",
			ApplicantDepartment: "行政部",
			PaymentAmount:       18900.00,
			PaymentReason:       "办公场地物业费",
			ContractNo:          "HT-2026-A002",
			ContractName:        "写字楼物业服务合同",
			BankAccount:         "6222021122334455990",
			BankName:            "中国工商银行成都分行",
			PayeeName:           "成都万达广场商业管理有限公司",
			Status:              models.StatusRevisited,
			CurrentStage:        models.StageBankWriteBack,
			AssignedTo:          &users[2].ID,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &yesterday,
		},
		{
			ApplicationNo:       "PAY-2026-0007",
			ApplicantName:       "郑涛",
			ApplicantDepartment: "研发中心",
			PaymentAmount:       275000.00,
			PaymentReason:       "云服务资源包年费用",
			ContractNo:          "HT-2026-R015",
			ContractName:        "阿里云服务包年采购合同",
			BankAccount:         "6225889988776655443",
			BankName:            "招商银行北京分行",
			PayeeName:           "阿里云计算有限公司",
			Status:              models.StatusRevisited,
			CurrentStage:        models.StageBankWriteBack,
			EvidenceMissing:     true,
			EvidenceMissingDesc: "缺少云服务消费明细对账单",
			AssignedTo:          &users[2].ID,
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &pastDue,
			IsOverdue:           true,
		},
		{
			ApplicationNo:       "PAY-2026-0008",
			ApplicantName:       "黄伟",
			ApplicantDepartment: "法务部",
			PaymentAmount:       92000.00,
			PaymentReason:       "外部法律咨询服务费",
			ContractNo:          "HT-2026-L005",
			ContractName:        "常年法律顾问服务合同",
			BankAccount:         "",
			BankName:            "",
			PayeeName:           "",
			Status:              models.StatusPendingAssignment,
			CurrentStage:        models.StagePaymentApplication,
			FailedReason:        "收款方银行账户信息为空，合同乙方信息未填写完整",
			CreatedBy:           users[0].ID,
			ImportBatchID:       &batch.ID,
			ExpectedDate:        &future,
		},
	}
	for i := range payments {
		db.Create(&payments[i])
	}

	importResults := []models.ImportResult{
		{BatchID: batch.ID, RowIndex: 1, ApplicationNo: "PAY-2026-0001", Status: models.ImportSuccess, PaymentID: &payments[0].ID},
		{BatchID: batch.ID, RowIndex: 2, ApplicationNo: "PAY-2026-0002", Status: models.ImportSuccess, PaymentID: &payments[1].ID},
		{BatchID: batch.ID, RowIndex: 3, ApplicationNo: "PAY-2026-0003", Status: models.ImportSuccess, PaymentID: &payments[2].ID},
		{BatchID: batch.ID, RowIndex: 4, ApplicationNo: "PAY-2026-0004", Status: models.ImportSuccess, PaymentID: &payments[3].ID},
		{BatchID: batch.ID, RowIndex: 5, ApplicationNo: "PAY-2026-0005", Status: models.ImportSuccess, PaymentID: &payments[4].ID},
		{BatchID: batch.ID, RowIndex: 6, ApplicationNo: "PAY-2026-0006", Status: models.ImportSuccess, PaymentID: &payments[5].ID},
		{BatchID: batch.ID, RowIndex: 7, ApplicationNo: "PAY-2026-0007", Status: models.ImportSuccess, PaymentID: &payments[6].ID},
		{BatchID: batch.ID, RowIndex: 8, ApplicationNo: "PAY-2026-0008", Status: models.ImportFailed, FailedReason: "收款方银行账户信息为空，合同乙方信息未填写完整", PaymentID: &payments[7].ID},
	}
	for i := range importResults {
		db.Create(&importResults[i])
	}

	attachments := []models.Attachment{
		{PaymentID: payments[0].ID, FileName: "付款申请单.pdf", FileType: "pdf", FileSize: 245000, FileURL: "/files/PAY-2026-0001/申请单.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[0].ID, FileName: "合同扫描件.pdf", FileType: "pdf", FileSize: 1200000, FileURL: "/files/PAY-2026-0001/合同.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[0].ID, FileName: "发票.jpg", FileType: "image", FileSize: 890000, FileURL: "/files/PAY-2026-0001/发票.jpg", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[1].ID, FileName: "付款申请单.pdf", FileType: "pdf", FileSize: 256000, FileURL: "/files/PAY-2026-0002/申请单.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[1].ID, FileName: "推广方案.docx", FileType: "doc", FileSize: 456000, FileURL: "/files/PAY-2026-0002/方案.docx", IsEvidence: false, UploadedBy: users[0].ID},
		{PaymentID: payments[2].ID, FileName: "采购合同.pdf", FileType: "pdf", FileSize: 3200000, FileURL: "/files/PAY-2026-0003/合同.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[2].ID, FileName: "报价单.xlsx", FileType: "excel", FileSize: 128000, FileURL: "/files/PAY-2026-0003/报价单.xlsx", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[3].ID, FileName: "培训协议.pdf", FileType: "pdf", FileSize: 567000, FileURL: "/files/PAY-2026-0004/协议.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[3].ID, FileName: "发票.jpg", FileType: "image", FileSize: 678000, FileURL: "/files/PAY-2026-0004/发票.jpg", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[4].ID, FileName: "合同扫描件V1.0.pdf", FileType: "pdf", FileSize: 2800000, FileURL: "/files/PAY-2026-0005/合同V1.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[4].ID, FileName: "合同扫描件V1.1.pdf", FileType: "pdf", FileSize: 2900000, FileURL: "/files/PAY-2026-0005/合同V1.1.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[5].ID, FileName: "物业服务合同.pdf", FileType: "pdf", FileSize: 1500000, FileURL: "/files/PAY-2026-0006/合同.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[5].ID, FileName: "物业发票.pdf", FileType: "pdf", FileSize: 234000, FileURL: "/files/PAY-2026-0006/发票.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[6].ID, FileName: "云服务合同.pdf", FileType: "pdf", FileSize: 1800000, FileURL: "/files/PAY-2026-0007/合同.pdf", IsEvidence: true, UploadedBy: users[0].ID},
		{PaymentID: payments[6].ID, FileName: "付款申请单.pdf", FileType: "pdf", FileSize: 278000, FileURL: "/files/PAY-2026-0007/申请单.pdf", IsEvidence: true, UploadedBy: users[0].ID},
	}
	for i := range attachments {
		db.Create(&attachments[i])
	}

	auditTrails := []models.AuditTrail{
		{PaymentID: payments[0].ID, Action: models.ActionProcess, Stage: models.StagePaymentApplication, ToStatus: models.StatusPendingAssignment, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "批量导入系统创建付款申请单", CreatedAt: now.Add(-2 * time.Hour)},
		{PaymentID: payments[1].ID, Action: models.ActionProcess, Stage: models.StagePaymentApplication, ToStatus: models.StatusPendingAssignment, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "批量导入系统创建，已标记缺失证据项", CreatedAt: now.Add(-2 * time.Hour)},
		{PaymentID: payments[2].ID, Action: models.ActionProcess, Stage: models.StagePaymentApplication, ToStatus: models.StatusPendingAssignment, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "批量导入系统创建，已标记逾期", CreatedAt: now.Add(-2 * time.Hour)},
		{PaymentID: payments[3].ID, Action: models.ActionAssign, Stage: models.StagePaymentApplication, ToStatus: models.StatusTransferred, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "分派给费用会计李会计处理", CreatedAt: now.Add(-90 * time.Minute)},
		{PaymentID: payments[3].ID, Action: models.ActionReturn, Stage: models.StageContractMatching, FromStatus: models.StatusTransferred, ToStatus: models.StatusTransferred, OperatorID: users[1].ID, OperatorName: users[1].Name, Remark: "合同匹配信息不一致，退回补正", RectifyContent: "合同乙方名称：合同显示「广州智慧教育咨询有限公司」，发票显示「广州智慧教育集团有限公司」，请核实并补充工商变更证明", CreatedAt: now.Add(-60 * time.Minute)},
		{PaymentID: payments[4].ID, Action: models.ActionAssign, Stage: models.StagePaymentApplication, ToStatus: models.StatusTransferred, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "分派给费用会计处理，注意版本冲突", CreatedAt: now.Add(-80 * time.Minute)},
		{PaymentID: payments[4].ID, Action: models.ActionProcess, Stage: models.StageContractMatching, FromStatus: models.StatusTransferred, ToStatus: models.StatusTransferred, OperatorID: users[1].ID, OperatorName: users[1].Name, Remark: "进入合同匹配阶段，检测到两个版本需确认", CreatedAt: now.Add(-40 * time.Minute)},
		{PaymentID: payments[5].ID, Action: models.ActionAssign, Stage: models.StagePaymentApplication, ToStatus: models.StatusTransferred, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "分派给费用会计处理", CreatedAt: now.Add(-3 * time.Hour)},
		{PaymentID: payments[5].ID, Action: models.ActionProcess, Stage: models.StageContractMatching, FromStatus: models.StatusTransferred, ToStatus: models.StatusTransferred, OperatorID: users[1].ID, OperatorName: users[1].Name, Remark: "合同匹配通过，进入银企回写阶段", CreatedAt: now.Add(-2 * time.Hour)},
		{PaymentID: payments[5].ID, Action: models.ActionTransfer, Stage: models.StageBankWriteBack, FromStatus: models.StatusTransferred, ToStatus: models.StatusRevisited, OperatorID: users[1].ID, OperatorName: users[1].Name, Remark: "提交财务经理复核", CreatedAt: now.Add(-90 * time.Minute)},
		{PaymentID: payments[5].ID, Action: models.ActionReview, Stage: models.StageBankWriteBack, FromStatus: models.StatusRevisited, ToStatus: models.StatusRevisited, OperatorID: users[2].ID, OperatorName: users[2].Name, Remark: "已回访，资料齐全可安排付款", CreatedAt: now.Add(-30 * time.Minute)},
		{PaymentID: payments[6].ID, Action: models.ActionAssign, Stage: models.StagePaymentApplication, ToStatus: models.StatusTransferred, OperatorID: users[0].ID, OperatorName: users[0].Name, Remark: "分派给费用会计处理", CreatedAt: now.Add(-4 * time.Hour)},
		{PaymentID: payments[6].ID, Action: models.ActionTransfer, Stage: models.StageBankWriteBack, FromStatus: models.StatusTransferred, ToStatus: models.StatusRevisited, OperatorID: users[1].ID, OperatorName: users[1].Name, Remark: "提交经理复核，注意缺失消费明细", CreatedAt: now.Add(-2 * time.Hour)},
	}
	for i := range auditTrails {
		db.Create(&auditTrails[i])
	}

	log.Println("Seed data created successfully!")
}
