package seed

import (
	"database/sql"
	"log"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

func SeedData(db *sql.DB) {
	hashPassword := func(pwd string) string {
		hash, _ := bcrypt.GenerateFromPassword([]byte(pwd), bcrypt.DefaultCost)
		return string(hash)
	}

	users := []struct {
		id       string
		username string
		password string
		name     string
		role     string
	}{
		{uuid.New().String(), "client_exec", "password123", "王执行", "client_exec"},
		{uuid.New().String(), "creative_dir", "password123", "李创意", "creative_director"},
		{uuid.New().String(), "account_dir", "password123", "张总监", "account_director"},
	}

	tx, err := db.Begin()
	if err != nil {
		log.Fatal(err)
	}

	var userIDs map[string]string = make(map[string]string)
	for _, u := range users {
		userIDs[u.role] = u.id
		_, err = tx.Exec("INSERT OR IGNORE INTO users (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)",
			u.id, u.username, hashPassword(u.password), u.name, u.role)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}
	}

	now := time.Now()
	demoPlans := []struct {
		id             string
		title          string
		clientName     string
		description    string
		status         string
		outcome        string
		totalBudget    float64
		deadline       time.Time
		createdBy      string
		assignee       string
		reviewer       string
		isOverdue      bool
		needCorrection bool
		lastCorrection string
		createdAt      time.Time
		updatedAt      time.Time
	}{
		{
			uuid.New().String(),
			"某品牌618大促媒介投放计划",
			"某知名电商品牌",
			"618期间全平台媒介投放，包含抖音、小红书、微博等平台",
			"待派发",
			"顺利",
			500000.0,
			now.AddDate(0, 0, 15),
			userIDs["client_exec"],
			"",
			"",
			false, false, "",
			now.AddDate(0, 0, -2), now.AddDate(0, 0, -2),
		},
		{
			uuid.New().String(),
			"新品上市媒介推广计划-护肤系列",
			"某化妆品公司",
			"新品护肤系列上市推广，需要KOL合作和信息流广告",
			"处理中",
			"缺证据",
			320000.0,
			now.AddDate(0, 0, 10),
			userIDs["client_exec"],
			userIDs["creative_director"],
			"",
			false, false, "",
			now.AddDate(0, 0, -5), now.AddDate(0, 0, -1),
		},
		{
			uuid.New().String(),
			"双11预热媒介计划-家电品类",
			"某家电品牌",
			"双11预热期媒介排期，主要覆盖家电品类用户群体",
			"处理中",
			"逾期",
			800000.0,
			now.AddDate(0, 0, -3),
			userIDs["client_exec"],
			userIDs["creative_director"],
			"",
			true, false, "",
			now.AddDate(0, 0, -20), now.AddDate(0, 0, -5),
		},
		{
			uuid.New().String(),
			"品牌升级媒介传播计划",
			"某食品企业",
			"品牌形象升级传播方案，需要传统媒体+新媒体组合投放",
			"待派发",
			"退回补正",
			450000.0,
			now.AddDate(0, 0, 20),
			userIDs["client_exec"],
			"",
			"",
			false, true,
			"预算分配明细不清晰，请补充各平台具体金额",
			now.AddDate(0, 0, -8), now.AddDate(0, 0, -3),
		},
		{
			uuid.New().String(),
			"Q3季度品牌曝光计划-运动品类",
			"某运动品牌",
			"Q3季度品牌曝光媒介计划，含赛事合作和达人投放",
			"已关闭",
			"顺利",
			600000.0,
			now.AddDate(0, 0, -10),
			userIDs["client_exec"],
			userIDs["creative_director"],
			userIDs["account_director"],
			false, false, "",
			now.AddDate(0, 0, -30), now.AddDate(0, 0, -10),
		},
		{
			uuid.New().String(),
			"母婴产品公益活动媒介计划",
			"某母婴品牌",
			"联合公益组织的品牌活动传播方案",
			"已关闭",
			"状态冲突",
			280000.0,
			now.AddDate(0, 0, -5),
			userIDs["client_exec"],
			userIDs["creative_director"],
			userIDs["account_director"],
			false, false, "",
			now.AddDate(0, 0, -25), now.AddDate(0, 0, -8),
		},
	}

	var planIDs []string
	for _, p := range demoPlans {
		planIDs = append(planIDs, p.id)
		var closedAt *time.Time
		if p.status == "已关闭" {
			t := now.AddDate(0, 0, -8)
			closedAt = &t
		}
		_, err = tx.Exec(`INSERT OR IGNORE INTO media_plans
			(id, title, client_name, description, status, outcome, total_budget, deadline,
			 created_by, assignee, reviewer, is_overdue, need_correction, last_correction,
			 created_at, updated_at, closed_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			p.id, p.title, p.clientName, p.description, p.status, p.outcome,
			p.totalBudget, p.deadline, p.createdBy, p.assignee, p.reviewer,
			p.isOverdue, p.needCorrection, p.lastCorrection,
			p.createdAt, p.updatedAt, closedAt)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}
	}

	for i, planID := range planIDs {
		schedID := uuid.New().String()
		platforms := []string{"抖音", "小红书", "微博", "微信朋友圈", "B站"}
		_, err = tx.Exec(`INSERT OR IGNORE INTO media_schedules
			(id, media_plan_id, platform, start_date, end_date, ad_slots, summary)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			schedID, planID, platforms[i%len(platforms)],
			now.AddDate(0, 0, -1), now.AddDate(0, 0, 30),
			50+i*10,
			platforms[i%len(platforms)]+"平台投放排期已初步确认，共"+string(rune('0'+5+i*1))+"个广告位待确认")
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		budgetID := uuid.New().String()
		planned := 100000.0 + float64(i*50000)
		actual := planned * (0.9 + float64(i)*0.02)
		_, err = tx.Exec(`INSERT OR IGNORE INTO budget_checks
			(id, media_plan_id, planned_budget, actual_budget, variance, summary)
			VALUES (?, ?, ?, ?, ?, ?)`,
			budgetID, planID, planned, actual, actual-planned,
			"预算核对完成，差异在可接受范围内")
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		reviewID := uuid.New().String()
		impressions := int64(5000000 + i*1000000)
		clickRate := 2.5 + float64(i)*0.3
		convRate := 1.2 + float64(i)*0.15
		_, err = tx.Exec(`INSERT OR IGNORE INTO effect_reviews
			(id, media_plan_id, impressions, click_rate, conversion_rate, summary)
			VALUES (?, ?, ?, ?, ?, ?)`,
			reviewID, planID, impressions, clickRate, convRate,
			"效果数据初步复盘，整体达到预期KPI")
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		attachID := uuid.New().String()
		_, err = tx.Exec(`INSERT OR IGNORE INTO attachments
			(id, media_plan_id, file_name, file_type, file_size, uploaded_by, uploaded_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			attachID, planID, "媒介计划附件"+string(rune('A'+i))+".pdf",
			"application/pdf", int64(102400+i*20480), userIDs["client_exec"], now.AddDate(0, 0, -i))
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		trackID := uuid.New().String()
		trackActions := []string{"创建媒介计划单", "派发至创意主管", "开始处理", "完成处理提交复核", "复核通过关闭"}
		action := trackActions[i%len(trackActions)]
		_, err = tx.Exec(`INSERT OR IGNORE INTO processing_tracks
			(id, media_plan_id, operator_id, operator_name, action, remark, from_status, to_status, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			trackID, planID, userIDs["client_exec"], "王执行", action,
			"系统自动记录", "", p.status, now.AddDate(0, 0, -i))
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		if i == 3 {
			corrID := uuid.New().String()
			_, err = tx.Exec(`INSERT OR IGNORE INTO correction_records
				(id, media_plan_id, operator_id, operator_name, reason, content, is_final, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				corrID, planID, userIDs["creative_director"], "李创意",
				"预算分配不清晰", "各平台预算占比需要补充明细，请补正", false, now.AddDate(0, 0, -3))
			if err != nil {
				tx.Rollback()
				log.Fatal(err)
			}
		}
	}

	err = tx.Commit()
	if err != nil {
		log.Fatal(err)
	}

	log.Println("Seed data inserted successfully")
}
