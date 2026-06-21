package seed

import (
	"database/sql"
	"fmt"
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

	userIDs := make(map[string]string)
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

	type planDef struct {
		id, title, clientName, description, status, outcome string
		totalBudget                                         float64
		deadline                                            time.Time
		createdBy, assignee, reviewer                       string
		isOverdue, needCorrection                           bool
		lastCorrection, rejectSource                        string
		createdAt, updatedAt                                time.Time
		tracks                                              []struct {
			operatorID, operatorName, action, remark, fromStatus, toStatus string
			offsetDays                                                     int
		}
		corrections []struct {
			operatorID, operatorName, reason, content, rejectSource string
			isFinal                                                 bool
			offsetDays                                              int
		}
	}

	plans := []planDef{
		{
			id: uuid.New().String(), title: "某品牌618大促媒介投放计划", clientName: "某知名电商品牌",
			description: "618期间全平台媒介投放，包含抖音、小红书、微博等平台",
			status:      "待派发", outcome: "顺利", totalBudget: 500000.0,
			deadline: now.AddDate(0, 0, 15), createdBy: userIDs["client_exec"],
			createdAt: now.AddDate(0, 0, -2), updatedAt: now.AddDate(0, 0, -2),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -2},
			},
		},
		{
			id: uuid.New().String(), title: "新品上市媒介推广计划-护肤系列", clientName: "某化妆品公司",
			description: "新品护肤系列上市推广，需要KOL合作和信息流广告",
			status:      "处理中", outcome: "缺证据", totalBudget: 320000.0,
			deadline: now.AddDate(0, 0, 10), createdBy: userIDs["client_exec"],
			assignee:  userIDs["creative_director"],
			createdAt: now.AddDate(0, 0, -5), updatedAt: now.AddDate(0, 0, -1),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -5},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -3},
				{userIDs["creative_director"], "李创意", "处理完成提交复核", "KOL合作证据不足，标记缺证据", "处理中", "处理中", -1},
			},
		},
		{
			id: uuid.New().String(), title: "双11预热媒介计划-家电品类", clientName: "某家电品牌",
			description: "双11预热期媒介排期，主要覆盖家电品类用户群体",
			status:      "处理中", outcome: "逾期", totalBudget: 800000.0,
			deadline: now.AddDate(0, 0, -3), createdBy: userIDs["client_exec"],
			assignee:  userIDs["creative_director"],
			isOverdue: true,
			createdAt: now.AddDate(0, 0, -20), updatedAt: now.AddDate(0, 0, -5),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -20},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -18},
				{userIDs["creative_director"], "李创意", "标记逾期", "截止日期已过，尚未完成处理", "处理中", "处理中", -5},
			},
		},
		{
			id: uuid.New().String(), title: "品牌升级媒介传播计划", clientName: "某食品企业",
			description: "品牌形象升级传播方案，需要传统媒体+新媒体组合投放",
			status:      "待派发", outcome: "退回补正", totalBudget: 450000.0,
			deadline: now.AddDate(0, 0, 20), createdBy: userIDs["client_exec"],
			needCorrection: true, lastCorrection: "预算分配明细不清晰，请补充各平台具体金额",
			rejectSource: "creative_return",
			createdAt:    now.AddDate(0, 0, -8), updatedAt: now.AddDate(0, 0, -3),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -8},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -6},
				{userIDs["creative_director"], "李创意", "退回补正", "预算分配明细不清晰，请补充各平台具体金额", "处理中", "待派发", -3},
			},
			corrections: []struct {
				operatorID, operatorName, reason, content, rejectSource string
				isFinal                                                 bool
				offsetDays                                              int
			}{
				{userIDs["creative_director"], "李创意", "预算分配不清晰", "各平台预算占比需要补充明细，请补正", "creative_return", false, -3},
			},
		},
		{
			id: uuid.New().String(), title: "Q3季度品牌曝光计划-运动品类", clientName: "某运动品牌",
			description: "Q3季度品牌曝光媒介计划，含赛事合作和达人投放",
			status:      "已关闭", outcome: "顺利", totalBudget: 600000.0,
			deadline: now.AddDate(0, 0, -10), createdBy: userIDs["client_exec"],
			assignee: userIDs["creative_director"], reviewer: userIDs["account_director"],
			createdAt: now.AddDate(0, 0, -30), updatedAt: now.AddDate(0, 0, -10),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -30},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -28},
				{userIDs["creative_director"], "李创意", "处理完成提交复核", "各项投放指标正常", "处理中", "处理中", -15},
				{userIDs["account_director"], "张总监", "复核通过并归档", "客户总监复核通过", "处理中", "已关闭", -10},
			},
		},
		{
			id: uuid.New().String(), title: "母婴产品公益活动媒介计划", clientName: "某母婴品牌",
			description: "联合公益组织的品牌活动传播方案",
			status:      "已关闭", outcome: "状态冲突", totalBudget: 280000.0,
			deadline: now.AddDate(0, 0, -5), createdBy: userIDs["client_exec"],
			assignee: userIDs["creative_director"], reviewer: userIDs["account_director"],
			createdAt: now.AddDate(0, 0, -25), updatedAt: now.AddDate(0, 0, -8),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -25},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -23},
				{userIDs["creative_director"], "李创意", "处理完成提交复核", "部分数据存在冲突", "处理中", "处理中", -14},
				{userIDs["account_director"], "张总监", "复核驳回", "数据来源不一致，需要重新核实后提交", "处理中", "处理中", -12},
				{userIDs["creative_director"], "李创意", "重新处理并提交复核", "已修正数据冲突，标记状态冲突", "处理中", "处理中", -10},
				{userIDs["account_director"], "张总监", "复核通过并归档", "客户总监复核通过（含状态冲突标注）", "处理中", "已关闭", -8},
			},
			corrections: []struct {
				operatorID, operatorName, reason, content, rejectSource string
				isFinal                                                 bool
				offsetDays                                              int
			}{
				{userIDs["account_director"], "张总监", "复核驳回", "数据来源不一致，需要重新核实后提交", "director_reject", false, -12},
				{userIDs["creative_director"], "李创意", "重新处理", "已修正数据冲突，标记状态冲突", "director_reject", true, -10},
			},
		},
		{
			id: uuid.New().String(), title: "年度品牌焕新广告投放计划", clientName: "某知名服装品牌",
			description: "品牌年度形象焕新项目，覆盖线上全渠道广告投放，配合新品发布节奏",
			status:      "处理中", outcome: "", totalBudget: 750000.0,
			deadline: now.AddDate(0, 0, 7), createdBy: userIDs["client_exec"],
			assignee:       userIDs["creative_director"],
			isOverdue:      false,
			needCorrection: true,
			lastCorrection: "创意素材版权归属不明确，且投放平台与策略文档有冲突，请核实后重新提交",
			rejectSource:   "director_reject",
			createdAt:      now.AddDate(0, 0, -12), updatedAt: now.AddDate(0, 0, -1),
			tracks: []struct {
				operatorID, operatorName, action, remark, fromStatus, toStatus string
				offsetDays                                                     int
			}{
				{userIDs["client_exec"], "王执行", "创建媒介计划单", "客户执行发起", "", "待派发", -12},
				{userIDs["creative_director"], "李创意", "派发并开始处理", "创意主管领取处理", "待派发", "处理中", -10},
				{userIDs["creative_director"], "李创意", "处理完成提交复核", "素材和投放策略初稿完成，提交复核", "处理中", "处理中", -4},
				{userIDs["account_director"], "张总监", "复核驳回", "创意素材版权归属不明确，且投放平台与策略文档有冲突，请核实后重新提交", "处理中", "处理中", -1},
			},
			corrections: []struct {
				operatorID, operatorName, reason, content, rejectSource string
				isFinal                                                 bool
				offsetDays                                              int
			}{
				{userIDs["account_director"], "张总监", "复核驳回", "创意素材版权归属不明确，且投放平台与策略文档有冲突，请核实后重新提交", "director_reject", false, -1},
			},
		},
	}

	for _, p := range plans {
		var closedAt *time.Time
		if p.status == "已关闭" {
			t := now.AddDate(0, 0, -8)
			closedAt = &t
		}
		_, err = tx.Exec(`INSERT OR IGNORE INTO media_plans
			(id, title, client_name, description, status, outcome, total_budget, deadline,
			 created_by, assignee, reviewer, is_overdue, need_correction, last_correction, reject_source,
			 created_at, updated_at, closed_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			p.id, p.title, p.clientName, p.description, p.status, p.outcome,
			p.totalBudget, p.deadline, p.createdBy, p.assignee, p.reviewer,
			p.isOverdue, p.needCorrection, p.lastCorrection, p.rejectSource,
			p.createdAt, p.updatedAt, closedAt)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		for _, t := range p.tracks {
			trackID := uuid.New().String()
			_, err = tx.Exec(`INSERT OR IGNORE INTO processing_tracks
				(id, media_plan_id, operator_id, operator_name, action, remark, from_status, to_status, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				trackID, p.id, t.operatorID, t.operatorName, t.action, t.remark,
				t.fromStatus, t.toStatus, now.AddDate(0, 0, t.offsetDays))
			if err != nil {
				tx.Rollback()
				log.Fatal(err)
			}
		}

		for _, c := range p.corrections {
			corrID := uuid.New().String()
			_, err = tx.Exec(`INSERT OR IGNORE INTO correction_records
				(id, media_plan_id, operator_id, operator_name, reason, content, reject_source, is_final, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				corrID, p.id, c.operatorID, c.operatorName, c.reason, c.content, c.rejectSource, c.isFinal,
				now.AddDate(0, 0, c.offsetDays))
			if err != nil {
				tx.Rollback()
				log.Fatal(err)
			}
		}
	}

	planIDs := make([]string, len(plans))
	for i, p := range plans {
		planIDs[i] = p.id
	}

	scheduleData := []struct {
		platform string
		adSlots  int
		summary  string
	}{
		{"抖音", 55, "抖音平台618期间投放排期，含开屏广告和信息流广告"},
		{"小红书", 60, "小红书KOL合作排期，覆盖美妆种草笔记"},
		{"微博", 70, "微博热搜+粉丝通投放排期，家电品类定向"},
		{"微信朋友圈", 75, "微信朋友圈广告投放排期，品牌升级传播"},
		{"B站", 65, "B站UP主合作+信息流，运动赛事联动"},
		{"抖音+小红书", 50, "双平台公益活动投放，母婴品牌传播"},
	}

	for i, planID := range planIDs {
		sched := scheduleData[i%len(scheduleData)]
		schedID := uuid.New().String()
		_, err = tx.Exec(`INSERT OR IGNORE INTO media_schedules
			(id, media_plan_id, platform, start_date, end_date, ad_slots, summary)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			schedID, planID, sched.platform,
			now.AddDate(0, 0, -1), now.AddDate(0, 0, 30),
			sched.adSlots, sched.summary)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		budgetID := uuid.New().String()
		planned := plans[i].totalBudget
		actual := planned * (0.92 + float64(i)*0.015)
		budgetSummary := fmt.Sprintf("计划预算¥%.0f，实际执行¥%.0f，差异%.1f%%", planned, actual, (actual-planned)/planned*100)
		_, err = tx.Exec(`INSERT OR IGNORE INTO budget_checks
			(id, media_plan_id, planned_budget, actual_budget, variance, summary)
			VALUES (?, ?, ?, ?, ?, ?)`,
			budgetID, planID, planned, actual, actual-planned, budgetSummary)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		reviewID := uuid.New().String()
		impressions := int64(5000000 + i*1200000)
		clickRate := 2.5 + float64(i)*0.35
		convRate := 1.2 + float64(i)*0.18
		effectSummary := fmt.Sprintf("曝光%d次，CTR %.1f%%，CVR %.1f%%", impressions, clickRate, convRate)
		_, err = tx.Exec(`INSERT OR IGNORE INTO effect_reviews
			(id, media_plan_id, impressions, click_rate, conversion_rate, summary)
			VALUES (?, ?, ?, ?, ?, ?)`,
			reviewID, planID, impressions, clickRate, convRate, effectSummary)
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}

		attachID := uuid.New().String()
		attachNames := []string{"媒介投放方案.pdf", "KOL合作清单.xlsx", "排期确认单.pdf", "预算分配表.xlsx", "效果复盘报告.pdf", "活动总结.pdf"}
		_, err = tx.Exec(`INSERT OR IGNORE INTO attachments
			(id, media_plan_id, file_name, file_type, file_size, uploaded_by, uploaded_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			attachID, planID, attachNames[i%len(attachNames)],
			"application/pdf", int64(102400+i*20480), userIDs["client_exec"], now.AddDate(0, 0, -i-1))
		if err != nil {
			tx.Rollback()
			log.Fatal(err)
		}
	}

	err = tx.Commit()
	if err != nil {
		log.Fatal(err)
	}

	log.Println("Seed data inserted successfully")
}
