package utils

import (
	"log"
	"time"

	"k12-assessment/models"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() {
	var err error
	DB, err = gorm.Open(sqlite.Open("data/assessment.db"), &gorm.Config{})
	if err != nil {
		log.Fatal("Failed to connect database:", err)
	}

	err = DB.AutoMigrate(
		&models.User{},
		&models.Assessment{},
		&models.Attachment{},
		&models.ProcessTrack{},
	)
	if err != nil {
		log.Fatal("Failed to migrate database:", err)
	}

	log.Println("Database initialized successfully")
}

func SeedData() {
	var count int64
	DB.Model(&models.User{}).Count(&count)
	if count > 0 {
		log.Println("Data already seeded, skipping")
		return
	}

	users := []models.User{
		{Username: "admin", Password: HashPassword("123456"), Name: "系统管理员", Role: models.RoleAdmin},
		{Username: "teacher1", Password: HashPassword("123456"), Name: "李老师", Role: models.RoleTeacher},
		{Username: "homeroom1", Password: HashPassword("123456"), Name: "王班主任", Role: models.RoleHomeroom},
		{Username: "principal1", Password: HashPassword("123456"), Name: "张校长", Role: models.RolePrincipal},
	}

	for _, user := range users {
		DB.Create(&user)
	}

	now := time.Now()
	t1 := now.AddDate(0, 0, -10)
	t2 := now.AddDate(0, 0, -7)
	t3 := now.AddDate(0, 0, -5)
	t4 := now.AddDate(0, 0, -3)
	t5 := now.AddDate(0, 0, -1)

	assessments := []models.Assessment{
		{
			StudentName: "张三", StudentID: "2024001", Grade: "三年级", Subject: "数学",
			AssessmentName: "期末数学测评", AssessmentDate: "2024-06-15", DueDate: "2024-06-25",
			Score: 85.5, Suggestion: "",
			Status: models.StatusNormal, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "李四", StudentID: "2024002", Grade: "三年级", Subject: "语文",
			AssessmentName: "期末语文测评", AssessmentDate: "2024-06-15", DueDate: "2024-06-20",
			Score: 0, Suggestion: "",
			Status: models.StatusLackMaterial, SignStatus: models.GroupAbnormal,
			AbnormalReason: "缺少报名表附件且成绩未录入，请教务老师补正",
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
		},
		{
			StudentName: "王五", StudentID: "2024003", Grade: "四年级", Subject: "英语",
			AssessmentName: "期末英语测评", AssessmentDate: "2024-06-10", DueDate: "2024-06-15",
			Score: 76.0, Suggestion: "",
			Status: models.StatusOverdue, SignStatus: models.GroupAbnormal,
			AbnormalReason: "已逾期5天，班主任未完成处理，需重新确认截止日期",
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
		},
		{
			StudentName: "赵六", StudentID: "2024004", Grade: "五年级", Subject: "数学",
			AssessmentName: "期中数学测评", AssessmentDate: "2024-04-20", DueDate: "2024-04-30",
			Score: 92.0, Suggestion: "基础扎实，逻辑思维能力突出，建议加强奥数训练，参加竞赛训练班",
			Status: models.StatusCompleted, SignStatus: models.GroupSigned,
			CreatedBy: 2, CreatorName: "李老师", HandlerID: 3, HandlerName: "王班主任",
			ReviewerID: 4, ReviewerName: "张校长",
			HandledAt: &t4, ReviewedAt: &t5,
		},
		{
			StudentName: "孙七", StudentID: "2024005", Grade: "二年级", Subject: "语文",
			AssessmentName: "单元测试", AssessmentDate: "2024-06-18", DueDate: "2024-06-28",
			Score: 68.0, Suggestion: "",
			Status: models.StatusReturned, SignStatus: models.GroupAbnormal,
			AbnormalReason: "成绩录入有误，原86写成68，且缺少学习建议，请核对后重新提交",
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
		},
		{
			StudentName: "周八", StudentID: "2024006", Grade: "六年级", Subject: "英语",
			AssessmentName: "毕业测评", AssessmentDate: "2024-06-12", DueDate: "2024-06-22",
			Score: 78.0, Suggestion: "英语基础一般，建议加强阅读训练，每天背诵20个单词并做阅读理解练习",
			Status: models.StatusCompleted, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
			HandledAt: &t5,
		},
		{
			StudentName: "吴九", StudentID: "2024007", Grade: "一年级", Subject: "数学",
			AssessmentName: "口算比赛", AssessmentDate: "2024-06-16", DueDate: "2024-06-26",
			Score: 95.0, Suggestion: "口算速度快、准确率高，建议开始训练简单的应用题和思维题",
			Status: models.StatusNormal, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "郑十", StudentID: "2024008", Grade: "四年级", Subject: "科学",
			AssessmentName: "实验测评", AssessmentDate: "2024-06-08", DueDate: "2024-06-18",
			Score: 88.0, Suggestion: "动手实验能力强，科学探究兴趣高，建议补充理论知识深度，参加科学社团",
			Status: models.StatusCompleted, SignStatus: models.GroupSigned,
			CreatedBy: 2, CreatorName: "李老师", HandlerID: 3, HandlerName: "王班主任",
			ReviewerID: 4, ReviewerName: "张校长",
			HandledAt: &t4, ReviewedAt: &t5,
		},
		{
			StudentName: "冯十一", StudentID: "2024009", Grade: "五年级", Subject: "语文",
			AssessmentName: "作文竞赛", AssessmentDate: "2024-06-14", DueDate: "2024-06-24",
			Score: 0, Suggestion: "",
			Status: models.StatusLackMaterial, SignStatus: models.GroupAbnormal,
			AbnormalReason: "缺少作文原稿扫描件，且成绩尚未登分",
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
		},
		{
			StudentName: "陈十二", StudentID: "2024010", Grade: "六年级", Subject: "数学",
			AssessmentName: "小升初模拟考", AssessmentDate: "2024-06-05", DueDate: "2024-06-15",
			Score: 82.0, Suggestion: "几何部分需加强，代数基础较好，建议多做综合模拟卷",
			Status: models.StatusReturned, SignStatus: models.GroupAbnormal,
			AbnormalReason: "校长复核发现学习建议深度不足，需要补充针对小升初的专项建议",
			CreatedBy: 2, CreatorName: "李老师",
			HandlerID: 3, HandlerName: "王班主任",
			CorrectionNote: "",
		},
	}

	for i := range assessments {
		DB.Create(&assessments[i])
	}

	tracks := []models.ProcessTrack{
		{AssessmentID: 1, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入期末数学测评，成绩已登记，学习建议待班主任填写", FromStatus: "/", ToStatus: "normal/to_sign", Score: 85.5, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 1, Action: "上传附件", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "上传报名表扫描件", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 85.5, Suggestion: "", CreatedAt: t1.Add(time.Hour)},

		{AssessmentID: 2, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入期末语文测评", FromStatus: "/", ToStatus: "normal/to_sign", Score: 0, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 2, Action: "班主任标记缺料", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "缺少报名表附件且成绩未录入，请教务老师补正", FromStatus: "normal/to_sign", ToStatus: "lack_material/abnormal", Score: 0, Suggestion: "", AbnormalReason: "缺少报名表附件且成绩未录入，请教务老师补正", CreatedAt: t3},

		{AssessmentID: 3, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入期末英语测评", FromStatus: "/", ToStatus: "normal/to_sign", Score: 76.0, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 3, Action: "班主任标记逾期", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "已逾期5天，班主任未完成处理，需重新确认截止日期", FromStatus: "normal/to_sign", ToStatus: "overdue/abnormal", Score: 76.0, Suggestion: "", AbnormalReason: "已逾期5天，班主任未完成处理，需重新确认截止日期", CreatedAt: t3},

		{AssessmentID: 4, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入期中数学测评，成绩完整", FromStatus: "/", ToStatus: "normal/to_sign", Score: 92.0, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 4, Action: "上传附件-报名表", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "上传报名表", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 92.0, Suggestion: "", CreatedAt: t1.Add(time.Hour)},
		{AssessmentID: 4, Action: "上传附件-成绩条", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "上传成绩条扫描件", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 92.0, Suggestion: "", CreatedAt: t1.Add(2 * time.Hour)},
		{AssessmentID: 4, Action: "班主任审核通过", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "成绩92分优秀，学习建议详实，审核通过", FromStatus: "normal/to_sign", ToStatus: "completed/to_sign", Score: 92.0, Suggestion: "基础扎实，逻辑思维能力突出，建议加强奥数训练，参加竞赛训练班", CreatedAt: t4},
		{AssessmentID: 4, Action: "上传附件-学习建议", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "上传学习建议文档", FromStatus: "completed/to_sign", ToStatus: "completed/to_sign", Score: 92.0, Suggestion: "基础扎实，逻辑思维能力突出，建议加强奥数训练，参加竞赛训练班", CreatedAt: t4.Add(time.Hour)},
		{AssessmentID: 4, Action: "校长复核通过", OperatorID: 4, OperatorName: "张校长", OperatorRole: "principal", Remark: "资料齐全、建议到位，复核通过并归档", FromStatus: "completed/to_sign", ToStatus: "completed/signed", Score: 92.0, Suggestion: "基础扎实，逻辑思维能力突出，建议加强奥数训练，参加竞赛训练班", CreatedAt: t5},

		{AssessmentID: 5, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入单元测试", FromStatus: "/", ToStatus: "normal/to_sign", Score: 86.0, Suggestion: "", CreatedAt: t2},
		{AssessmentID: 5, Action: "班主任退回", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "成绩录入有误，原86写成68，且缺少学习建议，请核对后重新提交", FromStatus: "normal/to_sign", ToStatus: "returned/abnormal", Score: 68.0, Suggestion: "", AbnormalReason: "成绩录入有误，原86写成68，且缺少学习建议，请核对后重新提交", CreatedAt: t4},

		{AssessmentID: 6, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入毕业测评", FromStatus: "/", ToStatus: "normal/to_sign", Score: 78.0, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 6, Action: "上传附件-报名表", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "上传报名表扫描件", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 78.0, Suggestion: "", CreatedAt: t1.Add(time.Hour)},
		{AssessmentID: 6, Action: "班主任审核通过", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "成绩和建议完整，待校长复核", FromStatus: "normal/to_sign", ToStatus: "completed/to_sign", Score: 78.0, Suggestion: "英语基础一般，建议加强阅读训练，每天背诵20个单词并做阅读理解练习", CreatedAt: t5},

		{AssessmentID: 7, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入口算比赛，成绩优秀95分", FromStatus: "/", ToStatus: "normal/to_sign", Score: 95.0, Suggestion: "口算速度快、准确率高，建议开始训练简单的应用题和思维题", CreatedAt: t2},
		{AssessmentID: 7, Action: "上传附件-报名表", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "报名表+成绩条上传", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 95.0, Suggestion: "口算速度快、准确率高，建议开始训练简单的应用题和思维题", CreatedAt: t2.Add(30 * time.Minute)},

		{AssessmentID: 8, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入科学实验测评", FromStatus: "/", ToStatus: "normal/to_sign", Score: 88.0, Suggestion: "", CreatedAt: t1},
		{AssessmentID: 8, Action: "上传附件-报名表", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "报名表+实验报告上传", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 88.0, Suggestion: "", CreatedAt: t1.Add(time.Hour)},
		{AssessmentID: 8, Action: "班主任审核通过", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "实验成绩和建议完整，通过", FromStatus: "normal/to_sign", ToStatus: "completed/to_sign", Score: 88.0, Suggestion: "动手实验能力强，科学探究兴趣高，建议补充理论知识深度，参加科学社团", CreatedAt: t4},
		{AssessmentID: 8, Action: "校长复核通过", OperatorID: 4, OperatorName: "张校长", OperatorRole: "principal", Remark: "资料完整，复核通过并归档", FromStatus: "completed/to_sign", ToStatus: "completed/signed", Score: 88.0, Suggestion: "动手实验能力强，科学探究兴趣高，建议补充理论知识深度，参加科学社团", CreatedAt: t5},

		{AssessmentID: 9, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入作文竞赛记录", FromStatus: "/", ToStatus: "normal/to_sign", Score: 0, Suggestion: "", CreatedAt: t2},
		{AssessmentID: 9, Action: "班主任标记缺料", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "缺少作文原稿扫描件，且成绩尚未登分", FromStatus: "normal/to_sign", ToStatus: "lack_material/abnormal", Score: 0, Suggestion: "", AbnormalReason: "缺少作文原稿扫描件，且成绩尚未登分", CreatedAt: t4},

		{AssessmentID: 10, Action: "教务创建测评记录", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "录入小升初模拟考", FromStatus: "/", ToStatus: "normal/to_sign", Score: 82.0, Suggestion: "几何部分需加强，代数基础较好，建议多做综合模拟卷", CreatedAt: t1},
		{AssessmentID: 10, Action: "上传附件-报名表", OperatorID: 2, OperatorName: "李老师", OperatorRole: "teacher", Remark: "上传报名表+答题卡", FromStatus: "normal/to_sign", ToStatus: "normal/to_sign", Score: 82.0, Suggestion: "几何部分需加强，代数基础较好，建议多做综合模拟卷", CreatedAt: t1.Add(time.Hour)},
		{AssessmentID: 10, Action: "班主任审核通过", OperatorID: 3, OperatorName: "王班主任", OperatorRole: "homeroom", Remark: "成绩和建议完整，提交复核", FromStatus: "normal/to_sign", ToStatus: "completed/to_sign", Score: 82.0, Suggestion: "几何部分需加强，代数基础较好，建议多做综合模拟卷", CreatedAt: t3},
		{AssessmentID: 10, Action: "校长复核退回", OperatorID: 4, OperatorName: "张校长", OperatorRole: "principal", Remark: "学习建议深度不足，需要补充针对小升初的专项建议", FromStatus: "completed/to_sign", ToStatus: "returned/abnormal", Score: 82.0, Suggestion: "几何部分需加强，代数基础较好，建议多做综合模拟卷", AbnormalReason: "校长复核发现学习建议深度不足，需要补充针对小升初的专项建议", CreatedAt: t5},
	}

	for _, t := range tracks {
		DB.Create(&t)
	}

	attachments := []models.Attachment{
		{AssessmentID: 1, Type: "enrollment", FileName: "报名表_张三.pdf", FileURL: "/uploads/enrollment_1.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(time.Hour)},

		{AssessmentID: 4, Type: "enrollment", FileName: "报名表_赵六.pdf", FileURL: "/uploads/enrollment_4.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(time.Hour)},
		{AssessmentID: 4, Type: "score", FileName: "成绩条_赵六.jpg", FileURL: "/uploads/score_4.jpg", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(2 * time.Hour)},
		{AssessmentID: 4, Type: "suggestion", FileName: "学习建议_赵六.doc", FileURL: "/uploads/suggestion_4.doc", UploadedBy: 3, UploaderName: "王班主任", CreatedAt: t4.Add(time.Hour)},

		{AssessmentID: 6, Type: "enrollment", FileName: "报名表_周八.pdf", FileURL: "/uploads/enrollment_6.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(time.Hour)},

		{AssessmentID: 7, Type: "enrollment", FileName: "报名表+成绩条_吴九.pdf", FileURL: "/uploads/enrollment_7.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t2.Add(30 * time.Minute)},

		{AssessmentID: 8, Type: "enrollment", FileName: "报名表+实验报告_郑十.pdf", FileURL: "/uploads/enrollment_8.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(time.Hour)},

		{AssessmentID: 10, Type: "enrollment", FileName: "报名表+答题卡_陈十二.pdf", FileURL: "/uploads/enrollment_10.pdf", UploadedBy: 2, UploaderName: "李老师", CreatedAt: t1.Add(time.Hour)},
	}

	for _, att := range attachments {
		DB.Create(&att)
	}

	log.Println("Seed data created successfully: 4用户, 10测评记录, 30处理轨迹, 8附件")
}
