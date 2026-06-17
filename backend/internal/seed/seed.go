package seed

import (
	"database/sql"
	"log"
	"park-investment-system/internal/database"
	"park-investment-system/internal/models"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

func SeedData() error {
	if err := seedUsers(); err != nil {
		return err
	}

	count := 0
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_applications").Scan(&count)
	attachmentCount := 0
	database.DB.QueryRow("SELECT COUNT(*) FROM attachments").Scan(&attachmentCount)
	if count > 0 && attachmentCount > 0 {
		log.Println("Data already seeded, skipping...")
		return nil
	}

	if err := seedApplications(); err != nil {
		return err
	}

	if err := seedAttachments(); err != nil {
		return err
	}

	log.Println("Seed data completed successfully")
	return nil
}

func hashPassword(password string) string {
	hashed, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hashed)
}

func seedUsers() error {
	users := []models.User{
		{
			ID:       "user-001",
			Username: "commissioner",
			Password: hashPassword("123456"),
			Role:     models.RoleCommissioner,
			Name:     "招商专员-张三",
		},
		{
			ID:       "user-002",
			Username: "supervisor",
			Password: hashPassword("123456"),
			Role:     models.RoleSupervisor,
			Name:     "招商主管-李四",
		},
		{
			ID:       "user-003",
			Username: "director",
			Password: hashPassword("123456"),
			Role:     models.RoleDirector,
			Name:     "园区负责人-王五",
		},
		{
			ID:       "user-004",
			Username: "commissioner2",
			Password: hashPassword("123456"),
			Role:     models.RoleCommissioner,
			Name:     "招商专员-赵六",
		},
	}

	for _, user := range users {
		var existing string
		err := database.DB.QueryRow("SELECT id FROM users WHERE username = ?", user.Username).Scan(&existing)
		if err == sql.ErrNoRows {
			_, err := database.DB.Exec(`
				INSERT INTO users (id, username, password, role, name)
				VALUES (?, ?, ?, ?, ?)
			`, user.ID, user.Username, user.Password, user.Role, user.Name)
			if err != nil {
				return err
			}
			log.Printf("Created user: %s (%s)", user.Username, user.Role)
		}
	}

	return nil
}

func generateApplicationNo() string {
	now := time.Now()
	return "RZ" + now.Format("2006") + uuid.New().String()[:6]
}

func seedApplications() error {
	now := time.Now()

	applications := []struct {
		app       models.EnterpriseApplication
		review    *models.QualificationReview
		reg       *models.EnterpriseRegistration
		auditTrail []struct {
			action       string
			fromStatus   string
			toStatus     string
			node         string
			operator     string
			opName       string
			opRole       string
			remark       string
			evidence     string
			rejectReason string
		}
	}{
		{
			app: models.EnterpriseApplication{
				ID:                 "app-001",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "科技创新有限公司",
				UnifiedCreditCode:  "91110000MA001ABC12",
				LegalPerson:        "陈明",
				ContactPerson:      "陈明",
				ContactPhone:       "13800138001",
				IndustryCategory:   "高新技术",
				RegisteredCapital:  "5000万元",
				IntendedParkArea:   "A区",
				LeaseArea:          800,
				BusinessScope:      "人工智能、软件开发、技术服务",
				Status:             models.StatusPending,
				SubStatus:          models.SubStatusToAssign,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNormal,
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -1),
				ExpectedFinishDate: now.AddDate(0, 0, 15),
				NodeDeadline:       now.AddDate(0, 0, 7),
			},
			review: &models.QualificationReview{
				ID:             "review-001",
				ApplicationID:  "app-001",
				BusinessLicense: "待提交",
				IdCard:         "待提交",
				ProofOfCapital: "待提交",
				LeaseContract:  "待提交",
				OtherMaterials: "待提交",
				ReviewOpinion:  "尚未提交资质材料，等待企业补齐",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-001",
				ApplicationID: "app-001",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "企业提交入驻申请，资料齐全",
					evidence:   "已上传营业执照、法人身份证",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-002",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "智能制造股份有限公司",
				UnifiedCreditCode:  "91310000MA1FL2YX34",
				LegalPerson:        "刘华",
				ContactPerson:      "刘经理",
				ContactPhone:       "13900139002",
				IndustryCategory:   "智能制造",
				RegisteredCapital:  "1亿元",
				IntendedParkArea:   "B区",
				LeaseArea:          1500,
				BusinessScope:      "智能装备制造、工业机器人研发",
				Status:             models.StatusAssigned,
				SubStatus:          models.SubStatusAssigned,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNearing,
				AssignedTo:         "user-004",
				AssignedToName:     "招商专员-赵六",
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -5),
				ExpectedFinishDate: now.AddDate(0, 0, 10),
				NodeDeadline:       now.AddDate(0, 0, 2),
			},
			review: &models.QualificationReview{
				ID:             "review-002",
				ApplicationID:  "app-002",
				BusinessLicense: "已提交",
				IdCard:         "已提交",
				ProofOfCapital: "待提交",
				LeaseContract:  "待提交",
				OtherMaterials: "待提交",
				ReviewOpinion:  "部分材料已提交，资本证明及租赁合同待补",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-002",
				ApplicationID: "app-002",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "大型制造企业申请入驻",
					evidence:   "完整资料已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给赵六跟进",
					evidence:   "月底集中处理批次第2号",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-003",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "新能源技术有限公司",
				UnifiedCreditCode:  "91440000MA5UHJKL56",
				LegalPerson:        "周强",
				ContactPerson:      "周强",
				ContactPhone:       "13700137003",
				IndustryCategory:   "新能源",
				RegisteredCapital:  "8000万元",
				IntendedParkArea:   "C区",
				LeaseArea:          2000,
				BusinessScope:      "新能源材料研发、动力电池生产",
				Status:             models.StatusProcessing,
				SubStatus:          models.SubStatusTransferred,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNormal,
				AssignedTo:         "user-001",
				AssignedToName:     "招商专员-张三",
				SubmittedBy:        "user-004",
				SubmittedByName:    "招商专员-赵六",
				SubmittedAt:        now.AddDate(0, 0, -3),
				ExpectedFinishDate: now.AddDate(0, 0, 12),
				NodeDeadline:       now.AddDate(0, 0, 5),
			},
			review: &models.QualificationReview{
				ID:             "review-003",
				ApplicationID:  "app-003",
				BusinessLicense: "已提交",
				IdCard:         "已提交",
				ProofOfCapital: "已提交",
				LeaseContract:  "待补充",
				OtherMaterials: "待提交",
				ReviewOpinion:  "基本材料已提交，租赁合同及其他材料待补",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-003",
				ApplicationID: "app-003",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "新能源企业申请入驻",
					evidence:   "资料已上传",
				},
				{
					action:     "转办",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "转由张三负责，企业有特殊需求",
					evidence:   "企业需求文档",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-004",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "生物医药科技有限公司",
				UnifiedCreditCode:  "91320000MA1B2CDE78",
				LegalPerson:        "吴芳",
				ContactPerson:      "吴芳",
				ContactPhone:       "13600136004",
				IndustryCategory:   "生物医药",
				RegisteredCapital:  "3000万元",
				IntendedParkArea:   "A区",
				LeaseArea:          600,
				BusinessScope:      "生物试剂研发、医疗器械生产",
				Status:             models.StatusReviewing,
				SubStatus:          models.SubStatusReviewing,
				CurrentNode:        models.NodeReview,
				WarningStatus:      models.WarningOverdue,
				AssignedTo:         "user-002",
				AssignedToName:     "招商主管-李四",
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -10),
				ExpectedFinishDate: now.AddDate(0, 0, 5),
				NodeDeadline:       now.AddDate(0, 0, -2),
				IsOverdue:          true,
				OverdueDays:        2,
			},
			review: &models.QualificationReview{
				ID:             "review-004",
				ApplicationID:  "app-004",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "待补充",
				ReviewOpinion:  "基本符合入驻条件，但租赁合同时效需补正",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-004",
				ApplicationID: "app-004",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "生物医药企业申请入驻",
					evidence:   "基础资料已提交",
				},
				{
					action:     "完成回访",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "已完成企业实地回访，情况属实",
					evidence:   "回访记录、现场照片",
				},
				{
					action:     "提交审核",
					fromStatus: models.StatusProcessing,
					toStatus:   models.StatusReviewing,
					node:       models.NodeReview,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "申请资料完整，提交主管审核",
					evidence:   "全套资质文件",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-005",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "电子商务有限公司",
				UnifiedCreditCode:  "91330000MA2CDEF901",
				LegalPerson:        "郑伟",
				ContactPerson:      "郑伟",
				ContactPhone:       "13500135005",
				IndustryCategory:   "电子商务",
				RegisteredCapital:  "1000万元",
				IntendedParkArea:   "D区",
				LeaseArea:          300,
				BusinessScope:      "互联网销售、跨境电商、供应链管理",
				Status:             models.StatusRejected,
				SubStatus:          models.SubStatusRejected,
				CurrentNode:        models.NodeReview,
				WarningStatus:      models.WarningNormal,
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -8),
				ExpectedFinishDate: now.AddDate(0, 0, 7),
				NodeDeadline:       now.AddDate(0, 0, 3),
			},
			review: &models.QualificationReview{
				ID:             "review-005",
				ApplicationID:  "app-005",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "未达标",
				ReviewResult:   "rejected",
				RejectReason:   "注册资本未达到园区最低要求（2000万元），且行业不属于园区重点扶持产业",
				ReviewedBy:     "user-002",
				ReviewedByName: "招商主管-李四",
				ReviewedAt:     &[]time.Time{now.AddDate(0, 0, -3)}[0],
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-005",
				ApplicationID: "app-005",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "电商企业申请入驻",
					evidence:   "资料已提交",
				},
				{
					action:       "退回",
					fromStatus:   models.StatusReviewing,
					toStatus:     models.StatusRejected,
					node:         models.NodeReview,
					operator:     "user-002",
					opName:       "招商主管-李四",
					opRole:       models.RoleSupervisor,
					remark:       "审核不通过，已通知企业补正",
					evidence:     "审核报告",
					rejectReason: "注册资本未达到园区最低要求（2000万元），且行业不属于园区重点扶持产业",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-006",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "信息技术有限公司",
				UnifiedCreditCode:  "91110000MA012MNO23",
				LegalPerson:        "孙丽",
				ContactPerson:      "孙丽",
				ContactPhone:       "13400134006",
				IndustryCategory:   "信息技术",
				RegisteredCapital:  "6000万元",
				IntendedParkArea:   "A区",
				LeaseArea:          1200,
				BusinessScope:      "云计算、大数据分析、信息安全",
				Status:             models.StatusRegistering,
				SubStatus:          models.SubStatusToConfirm,
				CurrentNode:        models.NodeRegister,
				WarningStatus:      models.WarningNormal,
				AssignedTo:         "user-003",
				AssignedToName:     "园区负责人-王五",
				SubmittedBy:        "user-004",
				SubmittedByName:    "招商专员-赵六",
				SubmittedAt:        now.AddDate(0, 0, -12),
				ExpectedFinishDate: now.AddDate(0, 0, 3),
				NodeDeadline:       now.AddDate(0, 0, 3),
			},
			review: &models.QualificationReview{
				ID:             "review-006",
				ApplicationID:  "app-006",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "已核验",
				OtherMaterials: "环评报告已通过",
				ReviewOpinion:  "符合园区产业导向，资质齐全，同意入驻",
				ReviewResult:   "approved",
				ReviewedBy:     "user-002",
				ReviewedByName: "招商主管-李四",
				ReviewedAt:     &[]time.Time{now.AddDate(0, 0, -5)}[0],
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-006",
				ApplicationID: "app-006",
				ParkArea:      "A区",
				Floor:         "3层",
				RoomNumber:    "301-305",
				Remarks:       "重点扶持企业，享受租金优惠",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "信息技术企业申请入驻",
					evidence:   "资料齐全",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给赵六跟进",
					evidence:   "月底集中处理批次第6号",
				},
				{
					action:     "完成回访",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "已完成企业回访，实力雄厚",
					evidence:   "回访报告",
				},
				{
					action:     "提交审核",
					fromStatus: models.StatusProcessing,
					toStatus:   models.StatusReviewing,
					node:       models.NodeReview,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "提交主管审核",
					evidence:   "全套资料",
				},
				{
					action:     "审核通过",
					fromStatus: models.StatusReviewing,
					toStatus:   models.StatusRegistering,
					node:       models.NodeRegister,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "审核通过，提交负责人确认",
					evidence:   "资质审核报告",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-007",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "先进材料科技有限公司",
				UnifiedCreditCode:  "91320000MA3GHIJ456",
				LegalPerson:        "钱峰",
				ContactPerson:      "钱总",
				ContactPhone:       "13300133007",
				IndustryCategory:   "新材料",
				RegisteredCapital:  "2亿元",
				IntendedParkArea:   "B区",
				LeaseArea:          3000,
				BusinessScope:      "新型复合材料研发、高性能材料生产",
				Status:             models.StatusCompleted,
				SubStatus:          models.SubStatusConfirmed,
				CurrentNode:        models.NodeCompleted,
				WarningStatus:      models.WarningNormal,
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -20),
				ExpectedFinishDate: now.AddDate(0, 0, -5),
				ActualFinishDate:   &[]time.Time{now.AddDate(0, 0, -6)}[0],
				NodeDeadline:       now.AddDate(0, 0, -5),
			},
			review: &models.QualificationReview{
				ID:             "review-007",
				ApplicationID:  "app-007",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "已核验",
				OtherMaterials: "专利证明12项",
				ReviewOpinion:  "国家高新技术企业，拥有多项核心专利，属于园区重点招商对象",
				ReviewResult:   "approved",
				ReviewedBy:     "user-002",
				ReviewedByName: "招商主管-李四",
				ReviewedAt:     &[]time.Time{now.AddDate(0, 0, -15)}[0],
			},
			reg: &models.EnterpriseRegistration{
				ID:              "reg-007",
				ApplicationID:   "app-007",
				RegistrationNo:  "RZ202606001",
				RegistrationDate: now.AddDate(0, 0, -6),
				ParkArea:        "B区",
				Floor:           "1-2层",
				RoomNumber:      "整层",
				ConfirmOpinion:  "同意入驻，按重点企业享受相关政策扶持",
				ConfirmedBy:     "user-003",
				ConfirmedByName: "园区负责人-王五",
				ConfirmedAt:     &[]time.Time{now.AddDate(0, 0, -6)}[0],
				IsRegistered:    true,
				Remarks:         "重点招商企业，已签订正式租赁合同",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "新材料龙头企业申请入驻",
					evidence:   "全套资质及专利证明",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "重点企业，由张三亲自跟进",
					evidence:   "领导批示",
				},
				{
					action:     "完成回访",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "已实地考察，企业实力强劲",
					evidence:   "考察报告、照片",
				},
				{
					action:     "提交审核",
					fromStatus: models.StatusProcessing,
					toStatus:   models.StatusReviewing,
					node:       models.NodeReview,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "提交审核",
					evidence:   "完整资料包",
				},
				{
					action:     "审核通过",
					fromStatus: models.StatusReviewing,
					toStatus:   models.StatusRegistering,
					node:       models.NodeRegister,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "优秀企业，同意入驻",
					evidence:   "审核报告",
				},
				{
					action:     "确认完成",
					fromStatus: models.StatusRegistering,
					toStatus:   models.StatusCompleted,
					node:       models.NodeCompleted,
					operator:   "user-003",
					opName:     "园区负责人-王五",
					opRole:     models.RoleDirector,
					remark:     "已完成入驻登记，企业正式入驻",
					evidence:   "入驻协议、登记回执",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-008",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "环保设备制造有限公司",
				UnifiedCreditCode:  "91370000MA4KLMN789",
				LegalPerson:        "冯刚",
				ContactPerson:      "冯经理",
				ContactPhone:       "13200132008",
				IndustryCategory:   "节能环保",
				RegisteredCapital:  "4000万元",
				IntendedParkArea:   "C区",
				LeaseArea:          1000,
				BusinessScope:      "环保设备制造、污水处理技术",
				Status:             models.StatusProcessing,
				SubStatus:          models.SubStatusVisited,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNormal,
				AssignedTo:         "user-001",
				AssignedToName:     "招商专员-张三",
				SubmittedBy:        "user-004",
				SubmittedByName:    "招商专员-赵六",
				SubmittedAt:        now.AddDate(0, 0, -4),
				ExpectedFinishDate: now.AddDate(0, 0, 11),
				NodeDeadline:       now.AddDate(0, 0, 4),
			},
			review: &models.QualificationReview{
				ID:             "review-008",
				ApplicationID:  "app-008",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "已核验",
				OtherMaterials: "待提交",
				ReviewOpinion:  "主要资质材料已核验通过，其他材料待补",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-008",
				ApplicationID: "app-008",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "环保设备企业申请入驻",
					evidence:   "资料已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给张三",
					evidence:   "月底集中处理批次第8号",
				},
				{
					action:     "完成回访",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "已完成企业回访，符合基本条件",
					evidence:   "回访记录",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-009",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "正常样本科技有限公司",
				UnifiedCreditCode:  "91110000MA9NORMAL01",
				LegalPerson:        "郑常",
				ContactPerson:      "郑经理",
				ContactPhone:       "13800138009",
				IndustryCategory:   "信息技术",
				RegisteredCapital:  "3000万元",
				IntendedParkArea:   "D区",
				LeaseArea:          800,
				BusinessScope:      "软件开发、信息技术服务",
				Status:             models.StatusAssigned,
				SubStatus:          models.SubStatusAssigned,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNormal,
				AssignedTo:         "user-004",
				AssignedToName:     "招商专员-赵六",
				SubmittedBy:        "user-004",
				SubmittedByName:    "招商专员-赵六",
				SubmittedAt:        now.AddDate(0, 0, -6),
				ExpectedFinishDate: now.AddDate(0, 0, 9),
				NodeDeadline:       now.AddDate(0, 0, 12),
				IsOverdue:          false,
				OverdueDays:        0,
			},
			review: &models.QualificationReview{
				ID:             "review-009",
				ApplicationID:  "app-009",
				BusinessLicense: "已提交",
				IdCard:         "已提交",
				ProofOfCapital: "待提交",
				LeaseContract:  "待提交",
				OtherMaterials: "待提交",
				ReviewOpinion:  "材料提交中，状态正常",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-009",
				ApplicationID: "app-009",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "正常样本企业申请入驻",
					evidence:   "基础资料已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给赵六跟进，状态正常",
					evidence:   "月底集中处理批次第9号",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-010",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "临期样本智能科技有限公司",
				UnifiedCreditCode:  "91110000MA9NEARIN02",
				LegalPerson:        "林期",
				ContactPerson:      "林总",
				ContactPhone:       "13800138010",
				IndustryCategory:   "人工智能",
				RegisteredCapital:  "5000万元",
				IntendedParkArea:   "A区",
				LeaseArea:          1200,
				BusinessScope:      "AI算法研发、智能硬件开发",
				Status:             models.StatusAssigned,
				SubStatus:          models.SubStatusAssigned,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningNearing,
				AssignedTo:         "user-001",
				AssignedToName:     "招商专员-张三",
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -8),
				ExpectedFinishDate: now.AddDate(0, 0, 3),
				NodeDeadline:       now.AddDate(0, 0, 2),
				IsOverdue:          false,
				OverdueDays:        0,
			},
			review: &models.QualificationReview{
				ID:             "review-010",
				ApplicationID:  "app-010",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "待提交",
				OtherMaterials: "待提交",
				ReviewOpinion:  "核心材料已提交，临期需加快处理",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-010",
				ApplicationID: "app-010",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "临期样本企业，需加快处理",
					evidence:   "核心资质已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "临期预警，请张三尽快完成",
					evidence:   "月底集中处理批次第10号，优先级高",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-011",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "逾期样本贸易有限公司",
				UnifiedCreditCode:  "91110000MA9OVERDU03",
				LegalPerson:        "于其",
				ContactPerson:      "于经理",
				ContactPhone:       "13800138011",
				IndustryCategory:   "电子商务",
				RegisteredCapital:  "1000万元",
				IntendedParkArea:   "B区",
				LeaseArea:          500,
				BusinessScope:      "跨境电商、国际贸易",
				Status:             models.StatusProcessing,
				SubStatus:          models.SubStatusTransferred,
				CurrentNode:        models.NodeApply,
				WarningStatus:      models.WarningOverdue,
				AssignedTo:         "user-004",
				AssignedToName:     "招商专员-赵六",
				SubmittedBy:        "user-004",
				SubmittedByName:    "招商专员-赵六",
				SubmittedAt:        now.AddDate(0, 0, -20),
				ExpectedFinishDate: now.AddDate(0, 0, -10),
				NodeDeadline:       now.AddDate(0, 0, -5),
				IsOverdue:          true,
				OverdueDays:        5,
			},
			review: &models.QualificationReview{
				ID:             "review-011",
				ApplicationID:  "app-011",
				BusinessLicense: "已提交",
				IdCard:         "已提交",
				ProofOfCapital: "待补充",
				LeaseContract:  "待补充",
				OtherMaterials: "待提交",
				ReviewOpinion:  "资料不完整，已逾期",
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-011",
				ApplicationID: "app-011",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-004",
					opName:     "招商专员-赵六",
					opRole:     models.RoleCommissioner,
					remark:     "逾期样本企业申请入驻",
					evidence:   "部分资料已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给赵六处理",
					evidence:   "月底集中处理批次第11号",
				},
				{
					action:     "转办处理",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "因工作繁忙转由赵六继续跟进，目前已逾期",
					evidence:   "工作交接记录",
				},
			},
		},
		{
			app: models.EnterpriseApplication{
				ID:                 "app-012",
				ApplicationNo:      generateApplicationNo(),
				EnterpriseName:     "已退回补正样本生物技术有限公司",
				UnifiedCreditCode:  "91110000MA9REJECT04",
				LegalPerson:        "卜郑",
				ContactPerson:      "卜经理",
				ContactPhone:       "13800138012",
				IndustryCategory:   "生物医药",
				RegisteredCapital:  "8000万元",
				IntendedParkArea:   "C区",
				LeaseArea:          2000,
				BusinessScope:      "生物制药研发、医疗器械生产",
				Status:             models.StatusRejected,
				SubStatus:          models.SubStatusRejected,
				CurrentNode:        models.NodeReview,
				WarningStatus:      models.WarningNormal,
				AssignedTo:         "user-001",
				AssignedToName:     "招商专员-张三",
				SubmittedBy:        "user-001",
				SubmittedByName:    "招商专员-张三",
				SubmittedAt:        now.AddDate(0, 0, -12),
				ExpectedFinishDate: now.AddDate(0, 0, 6),
				NodeDeadline:       now.AddDate(0, 0, 8),
				IsOverdue:          false,
				OverdueDays:        0,
			},
			review: &models.QualificationReview{
				ID:             "review-012",
				ApplicationID:  "app-012",
				BusinessLicense: "已核验",
				IdCard:         "已核验",
				ProofOfCapital: "已核验",
				LeaseContract:  "待补正",
				OtherMaterials: "待补正",
				ReviewOpinion:  "资质审核不通过，需要补正材料",
				ReviewResult:   "rejected",
				RejectReason:   "缺少环评批复文件、安全生产许可证，租赁合同未加盖公章",
				ReviewedBy:     "user-002",
				ReviewedByName: "招商主管-李四",
				ReviewedAt:     &[]time.Time{now.AddDate(0, 0, -1)}[0],
			},
			reg: &models.EnterpriseRegistration{
				ID:            "reg-012",
				ApplicationID: "app-012",
			},
			auditTrail: []struct {
				action       string
				fromStatus   string
				toStatus     string
				node         string
				operator     string
				opName       string
				opRole       string
				remark       string
				evidence     string
				rejectReason string
			}{
				{
					action:     "提交入驻申请",
					fromStatus: "",
					toStatus:   models.StatusPending,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "退回补正样本企业申请入驻",
					evidence:   "全套资料已提交",
				},
				{
					action:     "分派任务",
					fromStatus: models.StatusPending,
					toStatus:   models.StatusAssigned,
					node:       models.NodeApply,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "分派给张三跟进",
					evidence:   "月底集中处理批次第12号",
				},
				{
					action:     "完成回访",
					fromStatus: models.StatusAssigned,
					toStatus:   models.StatusProcessing,
					node:       models.NodeApply,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "已完成企业回访，资料齐全",
					evidence:   "回访记录、企业考察照片",
				},
				{
					action:     "提交审核",
					fromStatus: models.StatusProcessing,
					toStatus:   models.StatusReviewing,
					node:       models.NodeReview,
					operator:   "user-001",
					opName:     "招商专员-张三",
					opRole:     models.RoleCommissioner,
					remark:     "提交主管审核",
					evidence:   "全套资质资料",
				},
				{
					action:     "审核退回",
					fromStatus: models.StatusReviewing,
					toStatus:   models.StatusRejected,
					node:       models.NodeReview,
					operator:   "user-002",
					opName:     "招商主管-李四",
					opRole:     models.RoleSupervisor,
					remark:     "材料不齐全，需补正后重新提交",
					evidence:   "审核报告",
					rejectReason: "缺少环评批复文件、安全生产许可证，租赁合同未加盖公章",
				},
			},
		},
	}

	for _, item := range applications {
		tx, err := database.DB.Begin()
		if err != nil {
			return err
		}

		_, err = tx.Exec(`
			INSERT INTO enterprise_applications (
				id, application_no, enterprise_name, unified_credit_code, legal_person,
				contact_person, contact_phone, industry_category, registered_capital,
				intended_park_area, lease_area, business_scope, status, sub_status,
				current_node, warning_status, assigned_to, assigned_to_name,
				submitted_by, submitted_by_name, submitted_at, expected_finish_date,
				actual_finish_date, node_deadline, is_overdue, overdue_days
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			item.app.ID, item.app.ApplicationNo, item.app.EnterpriseName, item.app.UnifiedCreditCode,
			item.app.LegalPerson, item.app.ContactPerson, item.app.ContactPhone,
			item.app.IndustryCategory, item.app.RegisteredCapital, item.app.IntendedParkArea,
			item.app.LeaseArea, item.app.BusinessScope, item.app.Status, item.app.SubStatus,
			item.app.CurrentNode, item.app.WarningStatus, item.app.AssignedTo, item.app.AssignedToName,
			item.app.SubmittedBy, item.app.SubmittedByName, item.app.SubmittedAt,
			item.app.ExpectedFinishDate, item.app.ActualFinishDate, item.app.NodeDeadline,
			item.app.IsOverdue, item.app.OverdueDays,
		)
		if err != nil {
			tx.Rollback()
			return err
		}

		if item.review != nil {
			_, err = tx.Exec(`
				INSERT INTO qualification_reviews (
					id, application_id, business_license, id_card, proof_of_capital,
					lease_contract, other_materials, review_opinion, review_result,
					reject_reason, reviewed_by, reviewed_by_name, reviewed_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`,
				item.review.ID, item.review.ApplicationID, item.review.BusinessLicense,
				item.review.IdCard, item.review.ProofOfCapital, item.review.LeaseContract,
				item.review.OtherMaterials, item.review.ReviewOpinion, item.review.ReviewResult,
				item.review.RejectReason, item.review.ReviewedBy, item.review.ReviewedByName,
				item.review.ReviewedAt,
			)
			if err != nil {
				tx.Rollback()
				return err
			}
		}

		if item.reg != nil {
			_, err = tx.Exec(`
				INSERT INTO enterprise_registrations (
					id, application_id, registration_no, registration_date, park_area,
					floor, room_number, confirm_opinion, confirmed_by, confirmed_by_name,
					confirmed_at, is_registered, remarks
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`,
				item.reg.ID, item.reg.ApplicationID, item.reg.RegistrationNo,
				item.reg.RegistrationDate, item.reg.ParkArea, item.reg.Floor,
				item.reg.RoomNumber, item.reg.ConfirmOpinion, item.reg.ConfirmedBy,
				item.reg.ConfirmedByName, item.reg.ConfirmedAt, item.reg.IsRegistered,
				item.reg.Remarks,
			)
			if err != nil {
				tx.Rollback()
				return err
			}
		}

		for _, at := range item.auditTrail {
			_, err = tx.Exec(`
				INSERT INTO audit_trails (
					id, application_id, node, action, from_status, to_status,
					operator, operator_name, operator_role, remark, evidence, reject_reason
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`,
				uuid.New().String(), item.app.ID, at.node, at.action, at.fromStatus,
				at.toStatus, at.operator, at.opName, at.opRole, at.remark,
				at.evidence, at.rejectReason,
			)
			if err != nil {
				tx.Rollback()
				return err
			}
		}

		if err = tx.Commit(); err != nil {
			return err
		}

		log.Printf("Created application: %s - %s", item.app.ApplicationNo, item.app.EnterpriseName)
	}

	return nil
}

func seedAttachments() error {
	now := time.Now()

	attachments := []models.Attachment{
		{
			ID:             "att-001",
			ApplicationID:  "app-001",
			FileName:       "营业执照扫描件.pdf",
			FileType:       "application/pdf",
			FileSize:       2048000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -1),
		},
		{
			ID:             "att-004-1",
			ApplicationID:  "app-004",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1536000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -9),
		},
		{
			ID:             "att-004-2",
			ApplicationID:  "app-004",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       512000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -9),
		},
		{
			ID:             "att-004-3",
			ApplicationID:  "app-004",
			FileName:       "资质证明.pdf",
			FileType:       "application/pdf",
			FileSize:       3072000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -8),
		},
		{
			ID:             "att-005-1",
			ApplicationID:  "app-005",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1280000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -7),
		},
		{
			ID:             "att-005-2",
			ApplicationID:  "app-005",
			FileName:       "财务报表.xlsx",
			FileType:       "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			FileSize:       2560000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -7),
		},
		{
			ID:             "att-006-1",
			ApplicationID:  "app-006",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1792000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
		{
			ID:             "att-006-2",
			ApplicationID:  "app-006",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       480000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
		{
			ID:             "att-006-3",
			ApplicationID:  "app-006",
			FileName:       "资本证明.pdf",
			FileType:       "application/pdf",
			FileSize:       1024000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -10),
		},
		{
			ID:             "att-006-4",
			ApplicationID:  "app-006",
			FileName:       "租赁合同.pdf",
			FileType:       "application/pdf",
			FileSize:       3584000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -10),
		},
		{
			ID:             "att-007-1",
			ApplicationID:  "app-007",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       2048000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -19),
		},
		{
			ID:             "att-007-2",
			ApplicationID:  "app-007",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       500000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -19),
		},
		{
			ID:             "att-007-3",
			ApplicationID:  "app-007",
			FileName:       "资本证明.pdf",
			FileType:       "application/pdf",
			FileSize:       1536000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -18),
		},
		{
			ID:             "att-007-4",
			ApplicationID:  "app-007",
			FileName:       "租赁合同.pdf",
			FileType:       "application/pdf",
			FileSize:       4096000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -18),
		},
		{
			ID:             "att-007-5",
			ApplicationID:  "app-007",
			FileName:       "专利证书.pdf",
			FileType:       "application/pdf",
			FileSize:       5120000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -17),
		},
		{
			ID:             "att-008-1",
			ApplicationID:  "app-008",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1600000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -3),
		},
		{
			ID:             "att-008-2",
			ApplicationID:  "app-008",
			FileName:       "环保证明.pdf",
			FileType:       "application/pdf",
			FileSize:       2560000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -3),
		},
		{
			ID:             "att-009-1",
			ApplicationID:  "app-009",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1800000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -5),
		},
		{
			ID:             "att-009-2",
			ApplicationID:  "app-009",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       450000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -5),
		},
		{
			ID:             "att-010-1",
			ApplicationID:  "app-010",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       2200000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -7),
		},
		{
			ID:             "att-010-2",
			ApplicationID:  "app-010",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       520000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -7),
		},
		{
			ID:             "att-010-3",
			ApplicationID:  "app-010",
			FileName:       "资本证明.pdf",
			FileType:       "application/pdf",
			FileSize:       1700000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -7),
		},
		{
			ID:             "att-011-1",
			ApplicationID:  "app-011",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1300000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -19),
		},
		{
			ID:             "att-011-2",
			ApplicationID:  "app-011",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       410000,
			UploadedBy:     "user-004",
			UploadedByName: "招商专员-赵六",
			UploadedAt:     now.AddDate(0, 0, -19),
		},
		{
			ID:             "att-012-1",
			ApplicationID:  "app-012",
			FileName:       "营业执照.pdf",
			FileType:       "application/pdf",
			FileSize:       1900000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
		{
			ID:             "att-012-2",
			ApplicationID:  "app-012",
			FileName:       "法人身份证.jpg",
			FileType:       "image/jpeg",
			FileSize:       490000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
		{
			ID:             "att-012-3",
			ApplicationID:  "app-012",
			FileName:       "资本证明.pdf",
			FileType:       "application/pdf",
			FileSize:       2800000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
		{
			ID:             "att-012-4",
			ApplicationID:  "app-012",
			FileName:       "租赁合同(未盖章).pdf",
			FileType:       "application/pdf",
			FileSize:       3200000,
			UploadedBy:     "user-001",
			UploadedByName: "招商专员-张三",
			UploadedAt:     now.AddDate(0, 0, -11),
		},
	}

	for _, att := range attachments {
		_, err := database.DB.Exec(`
			INSERT INTO attachments (id, application_id, file_name, file_type, file_size, uploaded_by, uploaded_by_name, uploaded_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`,
			att.ID, att.ApplicationID, att.FileName, att.FileType,
			att.FileSize, att.UploadedBy, att.UploadedByName, att.UploadedAt,
		)
		if err != nil {
			return err
		}
		log.Printf("Created attachment: %s for application %s", att.FileName, att.ApplicationID)
	}

	return nil
}
