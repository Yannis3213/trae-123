package main

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func StatisticsRoutes(r *gin.RouterGroup) {
	stats := r.Group("/statistics")
	stats.Use(authMiddleware)
	{
		stats.GET("/dashboard", dashboardStatsHandler)
		stats.GET("/clinic", clinicStatsHandler)
		stats.GET("/service-type", serviceTypeStatsHandler)
		stats.GET("/role-workload", roleWorkloadHandler)
	}
}

func dashboardStatsHandler(c *gin.Context) {
	clinic := c.Query("clinic")

	clause := "1=1"
	var args []interface{}
	if clinic != "" && clinic != "全部" {
		clause = "clinic = ?"
		args = append(args, clinic)
	}

	var totalOrders, pendingImport, pendingVerify, pendingAudit, pendingProcess, processing, pendingFollowup, completed, rejected, conflict, overdue int
	var totalAmount, storedAmount, consumedAmount float64

	DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE "+clause, args...).Scan(&totalOrders)
	DB.QueryRow("SELECT COALESCE(SUM(amount),0), COALESCE(SUM(stored_amount),0), COALESCE(SUM(consumed_amount),0) FROM service_orders WHERE "+clause, args...).Scan(&totalAmount, &storedAmount, &consumedAmount)

	statusArgs := append([]interface{}(nil), args...)
	statusQuery := func(s string) int {
		var n int
		q := "COUNT(*) FROM service_orders WHERE (" + clause + ") AND status = ?"
		a := append(append([]interface{}(nil), statusArgs...), s)
		DB.QueryRow("SELECT "+q, a...).Scan(&n)
		return n
	}
	pendingImport = statusQuery("pending_import")
	pendingVerify = statusQuery("pending_verify")
	pendingAudit = statusQuery("pending_audit")
	pendingProcess = statusQuery("pending_process")
	processing = statusQuery("processing")
	pendingFollowup = statusQuery("pending_followup")
	completed = statusQuery("completed")
	rejected = statusQuery("rejected")
	conflict = statusQuery("conflict")

	DB.QueryRow(`
		SELECT COUNT(*) FROM service_orders WHERE (`+clause+`) 
		AND status NOT IN ('completed','rejected') 
		AND deadline IS NOT NULL AND deadline != '' AND deadline < datetime('now')
	`, args...).Scan(&overdue)

	var batchTotal, batchSuccess, batchFail int
	DB.QueryRow("SELECT COALESCE(SUM(total_count),0), COALESCE(SUM(success_count),0), COALESCE(SUM(fail_count),0) FROM import_batches").Scan(&batchTotal, &batchSuccess, &batchFail)

	var memberCount, memberWithBalance int
	var memberTotalBalance float64
	DB.QueryRow("SELECT COUNT(*), COALESCE(SUM(CASE WHEN balance > 0 THEN 1 ELSE 0 END),0), COALESCE(SUM(balance),0) FROM members").Scan(&memberCount, &memberWithBalance, &memberTotalBalance)

	c.JSON(http.StatusOK, gin.H{
		"overview": gin.H{
			"totalOrders":      totalOrders,
			"totalAmount":      totalAmount,
			"storedAmount":     storedAmount,
			"consumedAmount":   consumedAmount,
			"diffAmount":       storedAmount + consumedAmount,
			"overdue":          overdue,
			"conflict":         conflict,
		},
		"statusBreakdown": []gin.H{
			{"key": "pending_import", "label": "待导入", "count": pendingImport},
			{"key": "pending_verify", "label": "待核验", "count": pendingVerify},
			{"key": "pending_audit", "label": "待审计", "count": pendingAudit},
			{"key": "pending_process", "label": "待处理", "count": pendingProcess},
			{"key": "processing", "label": "处理中", "count": processing},
			{"key": "pending_followup", "label": "待回访", "count": pendingFollowup},
			{"key": "completed", "label": "已完成", "count": completed},
			{"key": "rejected", "label": "已驳回", "count": rejected},
			{"key": "conflict", "label": "状态冲突", "count": conflict},
		},
		"importStats": gin.H{
			"total":        batchTotal,
			"success":      batchSuccess,
			"fail":         batchFail,
			"successRate":  rate(batchSuccess, batchTotal),
		},
		"memberStats": gin.H{
			"total":          memberCount,
			"withBalance":    memberWithBalance,
			"totalBalance":   memberTotalBalance,
			"avgBalance":     float64(int(memberTotalBalance/float64(memberCount)*100)) / 100,
		},
		"alerts": []gin.H{
			{"level": "warning", "type": "overdue", "count": overdue, "message": "笔订单已逾期", "action": "/orders?status=all&overdue=1"},
			{"level": "danger", "type": "conflict", "count": conflict, "message": "笔订单状态冲突，需要审计介入", "action": "/orders?hasConflict=true"},
			{"level": "info", "type": "batch", "count": batchFail, "message": "条导入失败待处理", "action": "/import/failures"},
		},
	})
}

func clinicStatsHandler(c *gin.Context) {
	rows, err := DB.Query(`
		SELECT 
			clinic,
			COUNT(*) as total,
			COALESCE(SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END),0) as completed,
			COALESCE(SUM(CASE WHEN status='pending_verify' OR status='pending_audit' OR status='pending_process' THEN 1 ELSE 0 END),0) as pending,
			COALESCE(SUM(CASE WHEN status='conflict' THEN 1 ELSE 0 END),0) as conflict,
			COALESCE(SUM(amount),0) as total_amount,
			COALESCE(SUM(stored_amount),0) as stored_amount,
			COALESCE(SUM(consumed_amount),0) as consumed_amount
		FROM service_orders
		GROUP BY clinic
		ORDER BY total DESC
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			clinic          string
			total           int
			completed       int
			pending         int
			conflict        int
			totalAmount     float64
			storedAmount    float64
			consumedAmount  float64
		)
		rows.Scan(&clinic, &total, &completed, &pending, &conflict, &totalAmount, &storedAmount, &consumedAmount)
		list = append(list, gin.H{
			"clinic":         clinic,
			"total":          total,
			"completed":      completed,
			"pending":        pending,
			"conflict":       conflict,
			"totalAmount":    totalAmount,
			"storedAmount":   storedAmount,
			"consumedAmount": consumedAmount,
			"completionRate": rate(completed, total),
		})
	}
	c.JSON(http.StatusOK, list)
}

func serviceTypeStatsHandler(c *gin.Context) {
	rows, err := DB.Query(`
		SELECT 
			service_type,
			COUNT(*) as count,
			COALESCE(SUM(amount),0) as total_amount,
			COALESCE(SUM(stored_amount),0) as stored,
			COALESCE(SUM(consumed_amount),0) as consumed,
			COALESCE(SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END),0) as completed
		FROM service_orders
		GROUP BY service_type
		ORDER BY count DESC
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			st         string
			count      int
			totalAmt   float64
			stored     float64
			consumed   float64
			completed  int
		)
		rows.Scan(&st, &count, &totalAmt, &stored, &consumed, &completed)
		list = append(list, gin.H{
			"serviceType":   st,
			"count":         count,
			"totalAmount":   totalAmt,
			"storedAmount":  stored,
			"consumed":      consumed,
			"completed":     completed,
			"completeRate":  rate(completed, count),
		})
	}
	c.JSON(http.StatusOK, list)
}

func roleWorkloadHandler(c *gin.Context) {
	rows, err := DB.Query(`
		SELECT 
			operator_role,
			COUNT(*) as action_count,
			COUNT(DISTINCT service_order_id) as order_count
		FROM process_tracks
		GROUP BY operator_role
		ORDER BY action_count DESC
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()
	list := []gin.H{}
	for rows.Next() {
		var (
			role   string
			ac     int
			oc     int
		)
		rows.Scan(&role, &ac, &oc)
		list = append(list, gin.H{
			"role":         role,
			"roleLabel":    roleMap[role],
			"actionCount":  ac,
			"orderCount":   oc,
		})
	}
	c.JSON(http.StatusOK, list)
}
