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

	assessments := []models.Assessment{
		{
			StudentName: "张三", StudentID: "2024001", Grade: "三年级", Subject: "数学",
			AssessmentName: "期末数学测评", AssessmentDate: "2024-06-15", DueDate: "2024-06-25",
			Score: 85.5, Status: models.StatusNormal, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "李四", StudentID: "2024002", Grade: "三年级", Subject: "语文",
			AssessmentName: "期末语文测评", AssessmentDate: "2024-06-15", DueDate: "2024-06-20",
			Status: models.StatusLackMaterial, SignStatus: models.GroupAbnormal,
			AbnormalReason: "缺少学习建议附件",
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "王五", StudentID: "2024003", Grade: "四年级", Subject: "英语",
			AssessmentName: "期末英语测评", AssessmentDate: "2024-06-10", DueDate: "2024-06-15",
			Status: models.StatusOverdue, SignStatus: models.GroupAbnormal,
			AbnormalReason: "已逾期5天未处理",
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "赵六", StudentID: "2024004", Grade: "五年级", Subject: "数学",
			AssessmentName: "期中数学测评", AssessmentDate: "2024-04-20", DueDate: "2024-04-30",
			Score: 92.0, Suggestion: "基础扎实，建议加强奥数训练",
			Status: models.StatusCompleted, SignStatus: models.GroupSigned,
			CreatedBy: 2, CreatorName: "李老师", HandlerID: 3, HandlerName: "王班主任",
			ReviewerID: 4, ReviewerName: "张校长",
			HandledAt: &now, ReviewedAt: &now,
		},
		{
			StudentName: "孙七", StudentID: "2024005", Grade: "二年级", Subject: "语文",
			AssessmentName: "单元测试", AssessmentDate: "2024-06-18", DueDate: "2024-06-28",
			Status: models.StatusReturned, SignStatus: models.GroupAbnormal,
			AbnormalReason: "成绩录入有误，请核对后重新提交",
			CreatedBy: 2, CreatorName: "李老师", HandlerID: 3, HandlerName: "王班主任",
		},
		{
			StudentName: "周八", StudentID: "2024006", Grade: "六年级", Subject: "英语",
			AssessmentName: "毕业测评", AssessmentDate: "2024-06-12", DueDate: "2024-06-22",
			Score: 78.0, Status: models.StatusNormal, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "吴九", StudentID: "2024007", Grade: "一年级", Subject: "数学",
			AssessmentName: "口算比赛", AssessmentDate: "2024-06-16", DueDate: "2024-06-26",
			Status: models.StatusNormal, SignStatus: models.GroupToSign,
			CreatedBy: 2, CreatorName: "李老师",
		},
		{
			StudentName: "郑十", StudentID: "2024008", Grade: "四年级", Subject: "科学",
			AssessmentName: "实验测评", AssessmentDate: "2024-06-08", DueDate: "2024-06-18",
			Score: 88.0, Suggestion: "动手能力强，理论知识需加强",
			Status: models.StatusCompleted, SignStatus: models.GroupSigned,
			CreatedBy: 2, CreatorName: "李老师", HandlerID: 3, HandlerName: "王班主任",
			ReviewerID: 4, ReviewerName: "张校长",
			HandledAt: &now, ReviewedAt: &now,
		},
	}

	for i := range assessments {
		DB.Create(&assessments[i])
	}

	for _, id := range []uint{4, 8} {
		track1 := models.ProcessTrack{
			AssessmentID: id, Action: "创建测评记录",
			OperatorID: 2, OperatorName: "李老师", OperatorRole: string(models.RoleTeacher),
			Remark: "教务老师创建测评记录",
			FromStatus: "", ToStatus: string(models.StatusNormal),
			CreatedAt: now,
		}
		track2 := models.ProcessTrack{
			AssessmentID: id, Action: "班主任处理",
			OperatorID: 3, OperatorName: "王班主任", OperatorRole: string(models.RoleHomeroom),
			Remark: "班主任审核通过，成绩和建议完整",
			FromStatus: string(models.StatusNormal), ToStatus: string(models.StatusCompleted),
			CreatedAt: now,
		}
		track3 := models.ProcessTrack{
			AssessmentID: id, Action: "校长复核",
			OperatorID: 4, OperatorName: "张校长", OperatorRole: string(models.RolePrincipal),
			Remark: "校长复核通过，归档完成",
			FromStatus: string(models.StatusCompleted), ToStatus: string(models.StatusCompleted),
			CreatedAt: now,
		}
		DB.Create(&track1)
		DB.Create(&track2)
		DB.Create(&track3)
	}

	attachments := []models.Attachment{
		{
			AssessmentID: 1, Type: "enrollment", FileName: "报名表_张三.pdf",
			FileURL: "/uploads/enrollment_1.pdf", UploadedBy: 2, UploaderName: "李老师",
		},
		{
			AssessmentID: 4, Type: "enrollment", FileName: "报名表_赵六.pdf",
			FileURL: "/uploads/enrollment_4.pdf", UploadedBy: 2, UploaderName: "李老师",
		},
		{
			AssessmentID: 4, Type: "score", FileName: "成绩条_赵六.jpg",
			FileURL: "/uploads/score_4.jpg", UploadedBy: 2, UploaderName: "李老师",
		},
		{
			AssessmentID: 4, Type: "suggestion", FileName: "学习建议_赵六.doc",
			FileURL: "/uploads/suggestion_4.doc", UploadedBy: 3, UploaderName: "王班主任",
		},
	}

	for _, att := range attachments {
		DB.Create(&att)
	}

	log.Println("Seed data created successfully")
}
