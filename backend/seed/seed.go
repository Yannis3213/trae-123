package seed

import (
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"insurance-backend/config"
	"insurance-backend/models"
)

func hashPassword(pwd string) string {
	h, _ := bcrypt.GenerateFromPassword([]byte(pwd), bcrypt.DefaultCost)
	return string(h)
}

func SeedData(db *gorm.DB) {
	pwd := hashPassword("123456")
	now := time.Now()

	users := []models.User{
		{Username: "manager01", Password: pwd, FullName: "张经理", Role: config.RoleManager, CreatedAt: now.AddDate(0, 0, -30)},
		{Username: "underwriter01", Password: pwd, FullName: "李核保", Role: config.RoleUnderwriter, CreatedAt: now.AddDate(0, 0, -29)},
		{Username: "auditor01", Password: pwd, FullName: "王复核", Role: config.RoleAuditor, CreatedAt: now.AddDate(0, 0, -28)},
		{Username: "underwriter02", Password: pwd, FullName: "赵核保", Role: config.RoleUnderwriter, CreatedAt: now.AddDate(0, 0, -27)},
		{Username: "auditor02", Password: pwd, FullName: "备用审计", Role: config.RoleAuditor, CreatedAt: now.AddDate(0, 0, -26)},
	}
	for i := range users {
		var count int64
		db.Model(&models.User{}).Where("username = ?", users[i].Username).Count(&count)
		if count == 0 {
			db.Create(&users[i])
		} else {
			db.Where("username = ?", users[i].Username).First(&users[i])
		}
	}

	log.Printf("[SEED] 用户准备完成: manager01=%d, underwriter01=%d, auditor01=%d, underwriter02=%d, auditor02=%d",
		users[0].ID, users[1].ID, users[2].ID, users[3].ID, users[4].ID)

	managerID := users[0].ID
	underwriter1ID := users[1].ID
	auditor1ID := users[2].ID
	underwriter2ID := users[3].ID

	batch := models.BatchImport{
		BatchNo:          "BATCH20240101",
		FileName:         "2024Q1续保单.xlsx",
		Source:           "线下台账导入-北京分公司",
		TotalCount:       100,
		SuccessCount:     95,
		FailCount:        5,
		DifferenceDetail: `{"missing_fields":3, "duplicate_policy":2}`,
		ImportedBy:       managerID,
		ImportedAt:       now.AddDate(0, 0, -20),
	}
	var bc int64
	db.Model(&models.BatchImport{}).Where("batch_no = ?", batch.BatchNo).Count(&bc)
	if bc == 0 {
		db.Create(&batch)
	}

	makeTask := func(task models.RenewalTask) models.RenewalTask {
		var cnt int64
		db.Model(&models.RenewalTask{}).Where("task_no = ?", task.TaskNo).Count(&cnt)
		if cnt == 0 {
			db.Create(&task)
		} else {
			db.Where("task_no = ?", task.TaskNo).First(&task)
		}
		return task
	}

	addProc := func(taskID string, userID uint, action, prev, newS, remark string, vc int, t time.Time) {
		var cnt int64
		db.Model(&models.ProcessingRecord{}).
			Where("task_id = ? AND action = ? AND version_check = ?", taskID, action, vc).Count(&cnt)
		if cnt == 0 {
			db.Create(&models.ProcessingRecord{
				TaskID:         taskID,
				UserID:         userID,
				Action:         action,
				PreviousStatus: prev,
				NewStatus:      newS,
				Remark:         remark,
				VersionCheck:   vc,
				IpAddress:      "127.0.0.1",
				UserAgent:      "seed",
				CreatedAt:      t,
			})
		}
	}

	addAtt := func(taskID string, userID uint, fn, fp, ft, cat string, t time.Time) {
		var cnt int64
		db.Model(&models.Attachment{}).Where("task_id = ? AND file_name = ?", taskID, fn).Count(&cnt)
		if cnt == 0 {
			db.Create(&models.Attachment{
				TaskID:           taskID,
				FileName:         fn,
				FilePath:         fp,
				FileType:         ft,
				EvidenceCategory: cat,
				UploadedBy:       userID,
				UploadedAt:       t,
			})
		}
	}

	addExc := func(taskID string, userID uint, et, er, ev string, handled bool, t time.Time) {
		var cnt int64
		db.Model(&models.ExceptionLog{}).Where("task_id = ? AND exception_type = ? AND exception_reason = ?", taskID, et, er).Count(&cnt)
		if cnt == 0 {
			db.Create(&models.ExceptionLog{
				TaskID:          taskID,
				UserID:          userID,
				ExceptionType:   et,
				ExceptionReason: er,
				Evidence:        ev,
				Handled:         handled,
				CreatedAt:       t,
			})
		}
	}

	addNote := func(taskID string, userID uint, note, ss string, t time.Time) {
		var cnt int64
		db.Model(&models.AuditNote{}).Where("task_id = ? AND note = ?", taskID, note).Count(&cnt)
		if cnt == 0 {
			db.Create(&models.AuditNote{
				TaskID:         taskID,
				UserID:         userID,
				Note:           note,
				StatusSnapshot: ss,
				CreatedAt:      t,
			})
		}
	}

	exp1 := time.Date(2024, 3, 15, 0, 0, 0, 0, time.UTC)
	dl1 := time.Date(2024, 3, 10, 0, 0, 0, 0, time.UTC)
	task1 := makeTask(models.RenewalTask{
		ID:                   "task-uuid-000000000001",
		TaskNo:               "TASK2024001",
		CustomerName:         "张三",
		IdCard:               "110101199001011234",
		Phone:                "13800138001",
		InsuranceCompany:     "人保",
		PolicyNo:             "PICC2023001",
		ProductName:          "车险综合",
		OriginalExpireDate:   &exp1,
		RenewalDeadline:      &dl1,
		Priority:             config.PriorityMedium,
		Status:               config.StatusDraft,
		AssignedTo:           &underwriter1ID,
		Version:              1,
		BatchNo:              "BATCH20240101",
		OfflineLedgerNo:      "BJ-2024-001",
		CreatedBy:            managerID,
		RegistrationReminder: `{"date":"2024-02-20","channel":"短信","confirmed":true}`,
		QuoteConfirm:         `{"premium":3200,"discount":0.85,"customer_agree":true}`,
		PolicyWriteback:      `{"new_policy_no":"PICC2024X001","writeback_time":"2024-02-25"}`,
		CreatedAt:            now.AddDate(0, 0, -15),
		UpdatedAt:            now.AddDate(0, 0, -15),
	})
	addProc(task1.ID, managerID, "create", "", config.StatusDraft, "创建任务-张三车险续保", 1, now.AddDate(0, 0, -15))

	exp2 := time.Date(2024, 4, 1, 0, 0, 0, 0, time.UTC)
	dl2 := time.Date(2024, 3, 20, 0, 0, 0, 0, time.UTC)
	task2 := makeTask(models.RenewalTask{
		ID:                   "task-uuid-000000000002",
		TaskNo:               "TASK2024002",
		CustomerName:         "李四",
		IdCard:               "310101198505058888",
		Phone:                "13900139002",
		InsuranceCompany:     "平安",
		PolicyNo:             "PA2023A0088",
		ProductName:          "健康险",
		OriginalExpireDate:   &exp2,
		RenewalDeadline:      &dl2,
		Priority:             config.PriorityHigh,
		Status:               config.StatusVerifying,
		AssignedTo:           &underwriter1ID,
		CurrentHandler:       &underwriter1ID,
		Version:              4,
		BatchNo:              "BATCH20240101",
		OfflineLedgerNo:      "BJ-2024-002",
		CreatedBy:            managerID,
		RegistrationReminder: `{"date":"2024-02-28","channel":"电话","confirmed":true}`,
		QuoteConfirm:         `{"premium":5600,"discount":0.9,"customer_agree":true}`,
		CreatedAt:            now.AddDate(0, 0, -14),
		UpdatedAt:            now.AddDate(0, 0, -10),
	})
	t2t := now.AddDate(0, 0, -14)
	addProc(task2.ID, managerID, "create", "", config.StatusDraft, "创建任务-李四健康险", 1, t2t)
	t2t = t2t.Add(2 * time.Hour)
	addProc(task2.ID, managerID, "submit", config.StatusDraft, config.StatusPendingVerify, "初次提交，附件齐全", 1, t2t)
	t2t = t2t.Add(30 * time.Minute)
	addProc(task2.ID, underwriter1ID, "start_verify", config.StatusPendingVerify, config.StatusVerifying, "李核保开始核验", 2, t2t)
	addAtt(task2.ID, underwriter1ID, "verify_insurance_certificate.pdf", "/uploads/verify_insurance_certificate.pdf", "application/pdf", config.EvidVerify, t2t)
	addExc(task2.ID, underwriter1ID, config.ExcMissingEvidence, "缺少投保人签字确认函", "附件检查时发现缺失签字页", false, t2t.Add(10*time.Minute))

	exp3 := time.Date(2024, 1, 20, 0, 0, 0, 0, time.UTC)
	dl3 := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)
	task3 := makeTask(models.RenewalTask{
		ID:                   "task-uuid-000000000003",
		TaskNo:               "TASK2024003",
		CustomerName:         "王五",
		IdCard:               "440101197808081234",
		Phone:                "13700137003",
		InsuranceCompany:     "太保",
		PolicyNo:             "CPIC22-12345",
		ProductName:          "家财险",
		OriginalExpireDate:   &exp3,
		RenewalDeadline:      &dl3,
		Priority:             config.PriorityHigh,
		Status:               config.StatusPendingArchive,
		AssignedTo:           &underwriter2ID,
		CurrentHandler:       &underwriter2ID,
		Version:              5,
		BatchNo:              "BATCH20240101",
		OfflineLedgerNo:      "BJ-2024-003",
		CreatedBy:            managerID,
		RegistrationReminder: `{"date":"2024-01-02","channel":"上门拜访","confirmed":true}`,
		QuoteConfirm:         `{"premium":1280,"discount":1.0,"customer_agree":true}`,
		PolicyWriteback:      `{"new_policy_no":"CPIC24-99887","writeback_time":"2024-01-05"}`,
		CreatedAt:            now.AddDate(0, 0, -40),
		UpdatedAt:            now.AddDate(0, 0, -25),
	})
	t3t := now.AddDate(0, 0, -40)
	addProc(task3.ID, managerID, "create", "", config.StatusDraft, "创建任务-王五家财险", 1, t3t)
	t3t = t3t.Add(48 * time.Hour)
	addProc(task3.ID, managerID, "submit", config.StatusDraft, config.StatusPendingVerify, "提交赵核保审核", 1, t3t)
	t3t = t3t.Add(4 * time.Hour)
	addProc(task3.ID, underwriter2ID, "start_verify", config.StatusPendingVerify, config.StatusVerifying, "赵核保开始核验", 2, t3t)
	t3t = t3t.Add(3 * time.Hour)
	addProc(task3.ID, underwriter2ID, "verify_pass", config.StatusVerifying, config.StatusPendingArchive, "核验通过，进入归档", 3, t3t)
	addNote(task3.ID, auditor1ID, "材料齐全，等待最终归档", config.StatusPendingArchive, now.AddDate(0, 0, -22))
	addExc(task3.ID, auditor1ID, config.ExcOverdue, "续保已超期", "续保截止日1月15日已过", true, now.AddDate(0, 0, -23))

	exp4 := time.Date(2024, 5, 1, 0, 0, 0, 0, time.UTC)
	dl4 := time.Date(2024, 4, 20, 0, 0, 0, 0, time.UTC)
	task4 := makeTask(models.RenewalTask{
		ID:                   "task-uuid-000000000004",
		TaskNo:               "TASK2024004",
		CustomerName:         "赵六",
		IdCard:               "510101199212125678",
		Phone:                "13600136004",
		InsuranceCompany:     "国寿",
		PolicyNo:             "CL202399888",
		ProductName:          "重疾险",
		OriginalExpireDate:   &exp4,
		RenewalDeadline:      &dl4,
		Priority:             config.PriorityMedium,
		Status:               config.StatusToCorrect,
		AssignedTo:           &underwriter1ID,
		CurrentHandler:       &managerID,
		Version:              3,
		BatchNo:              "BATCH20240101",
		OfflineLedgerNo:      "BJ-2024-004",
		CreatedBy:            managerID,
		RegistrationReminder: `{"date":"2024-03-15","channel":"微信","confirmed":true}`,
		QuoteConfirm:         `{"premium":8900,"discount":0.92,"customer_agree":true}`,
		CreatedAt:            now.AddDate(0, 0, -12),
		UpdatedAt:            now.AddDate(0, 0, -8),
	})
	t4t := now.AddDate(0, 0, -12)
	addProc(task4.ID, managerID, "create", "", config.StatusDraft, "创建任务-赵六重疾险", 1, t4t)
	t4t = t4t.Add(24 * time.Hour)
	addProc(task4.ID, managerID, "submit", config.StatusDraft, config.StatusPendingVerify, "提交核保", 1, t4t)
	t4t = t4t.Add(5 * time.Hour)
	addProc(task4.ID, underwriter1ID, "verify_reject", config.StatusPendingVerify, config.StatusToCorrect, "被保险人健康告知未填完整，退回补正", 2, t4t)
	addExc(task4.ID, underwriter1ID, config.ExcReject, "被保险人健康告知未填完整", "健康告知问卷第3/5/7项均为空", false, t4t)
	addNote(task4.ID, auditor1ID, "待补正-补充告知", config.StatusToCorrect, now.AddDate(0, 0, -7))

	log.Println("[SEED] 示例数据初始化完成（幂等）")
}
