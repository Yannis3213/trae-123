package main

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

var statusMap = map[string]string{
	"pending_import":   "待导入",
	"pending_verify":   "待核验",
	"pending_audit":    "待审计",
	"pending_process":  "待处理",
	"processing":       "处理中",
	"pending_followup": "待回访",
	"completed":        "已完成",
	"rejected":         "已驳回",
	"conflict":         "状态冲突",
}

var serviceTypeMap = map[string]bool{
	"储值充值": true, "洁牙服务": true, "补牙治疗": true, "正畸服务": true,
	"种植牙": true, "美白服务": true, "根管治疗": true, "儿童齿科": true,
}

var roleStatusTransitions = map[string]map[string][]string{
	"nurse": {
		"pending_import":   {"pending_verify"},
		"processing":       {"pending_followup"},
		"pending_followup": {"completed"},
	},
	"finance": {
		"pending_verify": {"pending_audit"},
		"pending_audit":  {"pending_process"},
	},
	"clinic_manager": {
		"pending_audit":    {"pending_process"},
		"pending_process":  {"processing"},
		"pending_followup": {"completed"},
		"conflict":         {"pending_verify", "pending_audit", "pending_process"},
	},
	"auditor": {
		"pending_audit": {"pending_process", "rejected"},
		"conflict":      {"pending_verify", "pending_audit", "completed", "rejected"},
		"completed":     {"pending_verify"},
		"rejected":      {"pending_verify"},
	},
	"admin": {
		"pending_import":   {"pending_verify"},
		"pending_verify":   {"pending_audit"},
		"pending_audit":    {"pending_process", "rejected"},
		"pending_process":  {"processing"},
		"processing":       {"pending_followup"},
		"pending_followup": {"completed"},
		"conflict":         {"pending_verify", "pending_audit", "completed", "rejected"},
		"completed":        {"pending_verify"},
		"rejected":         {"pending_verify"},
	},
}

var roleStatusRules map[string][]string

func init() {
	roleStatusRules = make(map[string][]string)
	for role, transitions := range roleStatusTransitions {
		statusSet := make(map[string]bool)
		for from, tos := range transitions {
			statusSet[from] = true
			for _, to := range tos {
				statusSet[to] = true
			}
		}
		for s := range statusSet {
			roleStatusRules[role] = append(roleStatusRules[role], s)
		}
	}
}

func canTransition(role, fromStatus, toStatus string) bool {
	transitions, ok := roleStatusTransitions[role]
	if !ok {
		return false
	}
	allowedTargets, ok := transitions[fromStatus]
	if !ok {
		return false
	}
	for _, t := range allowedTargets {
		if t == toStatus {
			return true
		}
	}
	return false
}

func requiresAuditRemark(role string) bool {
	return role == "finance" || role == "auditor"
}

func isClinicBoundRole(role string) bool {
	return role == "clinic_manager" || role == "nurse"
}

func getCorrectRoleForTransition(role, currentStatus, targetStatus string) string {
	if !canTransition(role, currentStatus, targetStatus) {
		for r, transitions := range roleStatusTransitions {
			if r == role {
				continue
			}
			if targets, ok := transitions[currentStatus]; ok {
				for _, t := range targets {
					if t == targetStatus {
						return r
					}
				}
			}
		}
	}
	return role
}

func getCorrectRoleForConflict(role, currentStatus string) string {
	rolePriority := []string{"admin", "auditor", "clinic_manager", "finance", "nurse"}
	for _, r := range rolePriority {
		if r == role {
			continue
		}
		if canTransition(r, currentStatus, currentStatus) {
			return r
		}
		transitions := roleStatusTransitions[r]
		if _, ok := transitions[currentStatus]; ok {
			return r
		}
	}
	return "admin"
}

func ServiceOrderRoutes(r *gin.RouterGroup) {
	orders := r.Group("/service-orders")
	orders.Use(authMiddleware)
	{
		orders.GET("", listServiceOrdersHandler)
		orders.GET("/:id", getServiceOrderHandler)
		orders.POST("", createServiceOrderHandler)
		orders.PUT("/:id", updateServiceOrderHandler)
		orders.PATCH("/:id/status", updateStatusHandler)
		orders.PATCH("/batch-status", batchUpdateStatusHandler)
		orders.DELETE("/:id", deleteServiceOrderHandler)
		orders.GET("/:id/check-conflict", checkConflictHandler)
		orders.GET("/status-options", getStatusOptionsHandler)
		orders.GET("/service-types", getServiceTypesHandler)
		orders.GET("/batch-advance-failures", listBatchAdvanceFailuresHandler)
	}
}

func listServiceOrdersHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	keyword := c.Query("keyword")
	status := c.Query("status")
	clinic := c.Query("clinic")
	serviceType := c.Query("serviceType")
	source := c.Query("source")
	responsible := c.Query("responsible")
	memberNo := c.Query("memberNo")
	dateFrom := c.Query("dateFrom")
	dateTo := c.Query("dateTo")
	hasConflict := c.Query("hasConflict")
	sortBy := c.DefaultQuery("sortBy", "updated_at")
	sortOrder := c.DefaultQuery("sortOrder", "desc")

	query := `
		SELECT
			so.id, so.order_no, so.member_id, so.member_no, so.member_name,
			so.clinic, so.service_type, so.amount, so.stored_amount, so.consumed_amount,
			so.status, so.source, so.import_batch_no, so.responsible, so.deadline,
			so.process_opinion, so.audit_remark, so.created_by, so.created_at, so.updated_at,
			so.previous_status, so.status_changed_by, so.status_changed_at, so.correct_role,
			(SELECT COUNT(*) FROM attachments a WHERE a.service_order_id = so.id) as attachment_count,
			(SELECT COUNT(*) FROM process_tracks pt WHERE pt.service_order_id = so.id) as track_count,
			(SELECT COUNT(*) FROM import_failures if2 WHERE if2.batch_no = so.import_batch_no AND if2.order_no = so.order_no) as fail_count
		FROM service_orders so
		WHERE 1=1
	`
	var args []interface{}
	countQuery := `SELECT COUNT(*) FROM service_orders so WHERE 1=1`

	allowedStatuses := roleStatusRules[currentUser.Role]
	if currentUser.Role != "admin" && currentUser.Role != "auditor" {
		placeholders := strings.TrimRight(strings.Repeat("?,", len(allowedStatuses)), ",")
		query += fmt.Sprintf(" AND so.status IN (%s)", placeholders)
		countQuery += fmt.Sprintf(" AND so.status IN (%s)", placeholders)
		for _, s := range allowedStatuses {
			args = append(args, s)
		}
	}

	if isClinicBoundRole(currentUser.Role) {
		query += " AND so.clinic = ?"
		countQuery += " AND so.clinic = ?"
		args = append(args, currentUser.Clinic)
	}

	if keyword != "" {
		query += " AND (so.order_no LIKE ? OR so.member_no LIKE ? OR so.member_name LIKE ? OR so.responsible LIKE ?)"
		countQuery += " AND (so.order_no LIKE ? OR so.member_no LIKE ? OR so.member_name LIKE ? OR so.responsible LIKE ?)"
		kw := "%" + keyword + "%"
		for i := 0; i < 4; i++ {
			args = append(args, kw)
		}
	}
	if status != "" {
		query += " AND so.status = ?"
		countQuery += " AND so.status = ?"
		args = append(args, status)
	}
	if clinic != "" && clinic != "全部" {
		query += " AND so.clinic = ?"
		countQuery += " AND so.clinic = ?"
		args = append(args, clinic)
	}
	if serviceType != "" {
		query += " AND so.service_type = ?"
		countQuery += " AND so.service_type = ?"
		args = append(args, serviceType)
	}
	if source != "" {
		query += " AND so.source = ?"
		countQuery += " AND so.source = ?"
		args = append(args, source)
	}
	if responsible != "" {
		query += " AND so.responsible = ?"
		countQuery += " AND so.responsible = ?"
		args = append(args, responsible)
	}
	if memberNo != "" {
		query += " AND so.member_no = ?"
		countQuery += " AND so.member_no = ?"
		args = append(args, memberNo)
	}
	if dateFrom != "" {
		query += " AND so.created_at >= ?"
		countQuery += " AND so.created_at >= ?"
		args = append(args, dateFrom)
	}
	if dateTo != "" {
		query += " AND so.created_at <= ?"
		countQuery += " AND so.created_at <= ?"
		args = append(args, dateTo+" 23:59:59")
	}
	if hasConflict == "true" {
		query += " AND so.status = 'conflict'"
		countQuery += " AND so.status = 'conflict'"
	}

	if sortBy == "" {
		sortBy = "updated_at"
	}
	validSortColumns := map[string]bool{
		"id": true, "order_no": true, "created_at": true, "updated_at": true,
		"status": true, "amount": true, "deadline": true, "clinic": true,
	}
	if !validSortColumns[sortBy] {
		sortBy = "updated_at"
	}
	if sortOrder != "asc" {
		sortOrder = "desc"
	}
	query += fmt.Sprintf(" ORDER BY so.%s %s", sortBy, sortOrder)

	var total int
	countArgs := append([]interface{}(nil), args...)
	DB.QueryRow(countQuery, countArgs...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id              int64
			orderNo         string
			memberID        int64
			memberNo        string
			memberName      string
			clinicName      string
			serviceTypeVal  string
			amount          float64
			storedAmount    float64
			consumedAmount  float64
			statusVal       string
			sourceVal       string
			batchNo         sql.NullString
			resp            sql.NullString
			deadline        sql.NullString
			processOpinion  sql.NullString
			auditRemark     sql.NullString
			createdBy       sql.NullString
			createdAt       string
			updatedAt       string
			previousStatus  sql.NullString
			statusChangedBy sql.NullString
			statusChangedAt sql.NullString
			correctRole     sql.NullString
			attachCount     int
			trackCount      int
			failCount       int
		)
		rows.Scan(
			&id, &orderNo, &memberID, &memberNo, &memberName, &clinicName, &serviceTypeVal,
			&amount, &storedAmount, &consumedAmount, &statusVal, &sourceVal, &batchNo, &resp,
			&deadline, &processOpinion, &auditRemark, &createdBy, &createdAt, &updatedAt,
			&previousStatus, &statusChangedBy, &statusChangedAt, &correctRole,
			&attachCount, &trackCount, &failCount,
		)

		deadlineVal := ""
		if deadline.Valid {
			deadlineVal = deadline.String
			if t, err := time.Parse("2006-01-02 15:04:05", deadlineVal); err == nil {
				deadlineVal = t.Format("2006-01-02 15:04")
			}
		}

		list = append(list, gin.H{
			"id":              id,
			"orderNo":         orderNo,
			"memberId":        memberID,
			"memberNo":        memberNo,
			"memberName":      memberName,
			"clinic":          clinicName,
			"serviceType":     serviceTypeVal,
			"amount":          amount,
			"storedAmount":    storedAmount,
			"consumedAmount":  consumedAmount,
			"status":          statusVal,
			"statusLabel":     statusMap[statusVal],
			"source":          sourceVal,
			"sourceLabel":     map[bool]string{true: "批量导入", false: "手工录入"}[sourceVal == "batch_import"],
			"importBatchNo":   batchNo.String,
			"responsible":     resp.String,
			"deadline":        deadlineVal,
			"processOpinion":  processOpinion.String,
			"auditRemark":     auditRemark.String,
			"createdBy":       createdBy.String,
			"createdAt":       formatTime(createdAt),
			"updatedAt":       formatTime(updatedAt),
			"previousStatus":  previousStatus.String,
			"statusChangedBy": statusChangedBy.String,
			"statusChangedAt": formatTime(statusChangedAt.String),
			"correctRole":     correctRole.String,
			"attachmentCount": attachCount,
			"trackCount":      trackCount,
			"failCount":       failCount,
			"isOverdue":       isOverdue(deadlineVal, statusVal),
		})
	}

	statusStats := getStatusStats()
	statsQuery := `
		SELECT
			COUNT(*) as total,
			COALESCE(SUM(CASE WHEN source='batch_import' THEN 1 ELSE 0 END),0) as batch_count,
			COALESCE(SUM(CASE WHEN status='conflict' THEN 1 ELSE 0 END),0) as conflict_count,
			COALESCE(SUM(CASE WHEN deadline < ? AND status NOT IN ('completed','rejected') THEN 1 ELSE 0 END),0) as overdue_count
		FROM service_orders WHERE 1=1
	`
	now := time.Now().Format("2006-01-02 15:04:05")
	var totalAll, batchCount, conflictCount, overdueCount int
	DB.QueryRow(statsQuery, now).Scan(&totalAll, &batchCount, &conflictCount, &overdueCount)

	c.JSON(http.StatusOK, gin.H{
		"list":     list,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
		"summary": gin.H{
			"total":         totalAll,
			"batchCount":    batchCount,
			"conflictCount": conflictCount,
			"overdueCount":  overdueCount,
		},
		"statusStats": statusStats,
	})
}

func getStatusStats() []gin.H {
	rows, _ := DB.Query(`
		SELECT status, COUNT(*) as cnt
		FROM service_orders
		GROUP BY status
		ORDER BY cnt DESC
	`)
	defer rows.Close()
	stats := []gin.H{}
	for rows.Next() {
		var s string
		var cnt int
		rows.Scan(&s, &cnt)
		stats = append(stats, gin.H{
			"status": s,
			"label":  statusMap[s],
			"count":  cnt,
		})
	}
	return stats
}

func formatTime(t string) string {
	if t == "" {
		return ""
	}
	if parsed, err := time.Parse("2006-01-02 15:04:05", t); err == nil {
		return parsed.Format("2006-01-02 15:04")
	}
	return t
}

func isOverdue(deadline, status string) bool {
	if deadline == "" || status == "completed" || status == "rejected" {
		return false
	}
	t, err := time.Parse("2006-01-02 15:04", deadline)
	if err != nil {
		return false
	}
	return time.Now().After(t)
}

func getServiceOrderHandler(c *gin.Context) {
	id := c.Param("id")

	row := DB.QueryRow(`
		SELECT
			so.id, so.order_no, so.member_id, so.member_no, so.member_name,
			so.clinic, so.service_type, so.amount, so.stored_amount, so.consumed_amount,
			so.status, so.source, so.import_batch_no, so.responsible, so.deadline,
			so.process_opinion, so.audit_remark, so.import_note, so.created_by, so.created_at, so.updated_at,
			so.previous_status, so.status_changed_by, so.status_changed_at, so.status_change_reason, so.correct_role
		FROM service_orders so
		WHERE so.id = ?
	`, id)

	var (
		soID               int64
		orderNo            string
		memberID           int64
		memberNo           string
		memberName         string
		clinicName         string
		serviceTypeVal     string
		amount             float64
		storedAmount       float64
		consumedAmount     float64
		statusVal          string
		sourceVal          string
		batchNo            sql.NullString
		resp               sql.NullString
		deadline           sql.NullString
		processOpinion     sql.NullString
		auditRemark        sql.NullString
		importNote         sql.NullString
		createdBy          sql.NullString
		createdAt          string
		updatedAt          string
		previousStatus     sql.NullString
		statusChangedBy    sql.NullString
		statusChangedAt    sql.NullString
		statusChangeReason sql.NullString
		correctRole        sql.NullString
	)

	err := row.Scan(
		&soID, &orderNo, &memberID, &memberNo, &memberName, &clinicName, &serviceTypeVal,
		&amount, &storedAmount, &consumedAmount, &statusVal, &sourceVal, &batchNo, &resp,
		&deadline, &processOpinion, &auditRemark, &importNote, &createdBy, &createdAt, &updatedAt,
		&previousStatus, &statusChangedBy, &statusChangedAt, &statusChangeReason, &correctRole,
	)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "服务单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	deadlineVal := ""
	if deadline.Valid {
		deadlineVal = deadline.String
	}

	order := gin.H{
		"id":                soID,
		"orderNo":           orderNo,
		"memberId":          memberID,
		"memberNo":          memberNo,
		"memberName":        memberName,
		"clinic":            clinicName,
		"serviceType":       serviceTypeVal,
		"amount":            amount,
		"storedAmount":      storedAmount,
		"consumedAmount":    consumedAmount,
		"status":            statusVal,
		"statusLabel":       statusMap[statusVal],
		"source":            sourceVal,
		"sourceLabel":       map[bool]string{true: "批量导入", false: "手工录入"}[sourceVal == "batch_import"],
		"importBatchNo":     batchNo.String,
		"responsible":       resp.String,
		"deadline":          deadlineVal,
		"processOpinion":    processOpinion.String,
		"auditRemark":       auditRemark.String,
		"importNote":        importNote.String,
		"createdBy":         createdBy.String,
		"createdAt":         formatTime(createdAt),
		"updatedAt":         formatTime(updatedAt),
		"previousStatus":    previousStatus.String,
		"statusChangedBy":   statusChangedBy.String,
		"statusChangedAt":   formatTime(statusChangedAt.String),
		"statusChangeReason": statusChangeReason.String,
		"correctRole":       correctRole.String,
	}

	attachments := getAttachmentsByOrderID(soID)
	tracks := getTracksByOrderID(soID)
	storedRecords := getStoredRecordsByOrderID(soID)
	consumeRecords := getConsumeRecordsByOrderID(soID)
	followupRecords := getFollowupRecordsByOrderID(soID)
	failures := getFailuresByOrder(orderNo, batchNo.String)

	c.JSON(http.StatusOK, gin.H{
		"order":           order,
		"attachments":     attachments,
		"tracks":          tracks,
		"storedRecords":   storedRecords,
		"consumeRecords":  consumeRecords,
		"followupRecords": followupRecords,
		"failures":        failures,
		"evidenceSummary": gin.H{
			"storedCount":    len(storedRecords),
			"consumeCount":   len(consumeRecords),
			"followupCount":  len(followupRecords),
			"attachmentCount": len(attachments),
			"trackCount":     len(tracks),
			"failureCount":   len(failures),
		},
	})
}

func createServiceOrderHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	var req struct {
		MemberNo       string  `json:"memberNo"`
		MemberName     string  `json:"memberName"`
		Clinic         string  `json:"clinic"`
		ServiceType    string  `json:"serviceType"`
		Amount         float64 `json:"amount"`
		Responsible    string  `json:"responsible"`
		Deadline       string  `json:"deadline"`
		ProcessOpinion string  `json:"processOpinion"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	if req.MemberNo == "" || req.ServiceType == "" || req.Amount <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "会员编号、服务类型、金额不能为空"})
		return
	}

	var memberID int64
	var memberName string
	err := DB.QueryRow("SELECT id, name FROM members WHERE member_no = ?", req.MemberNo).Scan(&memberID, &memberName)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusBadRequest, gin.H{"error": "会员不存在，请先创建会员", "field": "memberNo"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if req.MemberName == "" {
		req.MemberName = memberName
	}

	orderNo := fmt.Sprintf("SO%06d%04d", time.Now().Year()*10000+int(time.Now().Month())*100+time.Now().Day(), time.Now().Unix()%10000)

	result, err := DB.Exec(`
		INSERT INTO service_orders
		(order_no, member_id, member_no, member_name, clinic, service_type, amount,
		 status, source, responsible, deadline, process_opinion, created_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, orderNo, memberID, req.MemberNo, req.MemberName, req.Clinic, req.ServiceType, req.Amount,
		"pending_verify", "manual", req.Responsible, req.Deadline, req.ProcessOpinion, currentUser.RealName,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	id, _ := result.LastInsertId()

	addTrack(id, "创建服务单", "", "pending_verify", currentUser.RealName, currentUser.Role, "手工创建服务单")

	c.JSON(http.StatusOK, gin.H{
		"message": "创建成功",
		"id":      id,
		"orderNo": orderNo,
	})
}

func updateServiceOrderHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)
	id := c.Param("id")

	var req struct {
		Responsible    string   `json:"responsible"`
		Deadline       string   `json:"deadline"`
		ProcessOpinion string   `json:"processOpinion"`
		AuditRemark    string   `json:"auditRemark"`
		Amount         *float64 `json:"amount"`
		StoredAmount   *float64 `json:"storedAmount"`
		ConsumedAmount *float64 `json:"consumedAmount"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if requiresAuditRemark(currentUser.Role) && req.AuditRemark == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":    "审计备注为必填项",
			"missing":  []string{"auditRemark"},
			"requiredForRole": currentUser.Role,
		})
		return
	}

	var oldStatus, oldResp, oldDeadline, oldOpinion, oldRemark string
	DB.QueryRow("SELECT status, COALESCE(responsible,''), COALESCE(deadline,''), COALESCE(process_opinion,''), COALESCE(audit_remark,'') FROM service_orders WHERE id = ?", id).Scan(
		&oldStatus, &oldResp, &oldDeadline, &oldOpinion, &oldRemark)

	if oldStatus == "completed" && currentUser.Role != "admin" {
		c.JSON(http.StatusForbidden, gin.H{"error": "已完成的服务单不能修改", "needRole": "系统管理员"})
		return
	}

	if req.Responsible == "" || req.Deadline == "" || req.ProcessOpinion == "" {
		missing := []string{}
		if req.Responsible == "" { missing = append(missing, "责任人") }
		if req.Deadline == "" { missing = append(missing, "截止时间") }
		if req.ProcessOpinion == "" { missing = append(missing, "处理意见") }
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "队列刷新前必须核验完整信息",
			"missing": missing,
			"hint":    fmt.Sprintf("请补充: %s", strings.Join(missing, "、")),
		})
		return
	}

	query := `UPDATE service_orders SET
		responsible = ?, deadline = ?, process_opinion = ?, audit_remark = ?,
		updated_at = ?
	`
	args := []interface{}{req.Responsible, req.Deadline, req.ProcessOpinion, req.AuditRemark, time.Now().Format("2006-01-02 15:04:05")}

	if req.Amount != nil {
		query += ", amount = ?"
		args = append(args, *req.Amount)
	}
	if req.StoredAmount != nil {
		query += ", stored_amount = ?"
		args = append(args, *req.StoredAmount)
	}
	if req.ConsumedAmount != nil {
		query += ", consumed_amount = ?"
		args = append(args, *req.ConsumedAmount)
	}

	query += " WHERE id = ?"
	args = append(args, id)

	_, err := DB.Exec(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	changeNote := fmt.Sprintf("修改信息: 责任人[%s→%s] 截止时间[%s→%s] 意见[%s→%s]",
		oldResp, req.Responsible, oldDeadline, req.Deadline, oldOpinion, req.ProcessOpinion)
	addTrack(strToInt64(id), "修改信息", oldStatus, oldStatus, currentUser.RealName, currentUser.Role, changeNote)

	c.JSON(http.StatusOK, gin.H{"message": "更新成功"})
}

func updateStatusHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)
	id := c.Param("id")

	var req struct {
		TargetStatus string `json:"targetStatus"`
		Remark       string `json:"remark"`
		Force        bool   `json:"force"`
		ConflictNote string `json:"conflictNote"`
		AuditRemark  string `json:"auditRemark"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var currentStatus, currentClinic, responsible, deadline, processOpinion, auditRemark, orderNo string
	err := DB.QueryRow(`
		SELECT status, COALESCE(clinic,''), COALESCE(responsible,''), COALESCE(deadline,''), COALESCE(process_opinion,''), COALESCE(audit_remark,''), order_no
		FROM service_orders WHERE id = ?
	`, id).Scan(&currentStatus, &currentClinic, &responsible, &deadline, &processOpinion, &auditRemark, &orderNo)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "服务单不存在"})
		return
	}

	if isClinicBoundRole(currentUser.Role) && currentUser.Clinic != currentClinic {
		c.JSON(http.StatusForbidden, gin.H{
			"error":      fmt.Sprintf("当前角色[%s]仅能处理本门店[%s]的订单，该订单属于[%s]", roleMap[currentUser.Role], currentUser.Clinic, currentClinic),
			"needRole":   "admin",
			"orderClinic": currentClinic,
			"userClinic":  currentUser.Clinic,
		})
		return
	}

	if currentStatus == req.TargetStatus && !req.Force {
		correctRole := getCorrectRoleForConflict(currentUser.Role, currentStatus)
		now := time.Now().Format("2006-01-02 15:04:05")
		DB.Exec("UPDATE service_orders SET previous_status = ?, correct_role = ?, status_changed_by = ?, status_changed_at = ?, status_change_reason = ?, updated_at = ? WHERE id = ?",
			currentStatus, correctRole, currentUser.RealName, now, "状态冲突：目标状态与当前状态相同，保留原值", now, id)
		c.JSON(http.StatusConflict, gin.H{
			"error":             "状态冲突：目标状态与当前状态相同，保留原值",
			"current":           currentStatus,
			"currentLabel":      statusMap[currentStatus],
			"target":            req.TargetStatus,
			"preserved":         true,
			"previousStatus":    currentStatus,
			"correctRole":       correctRole,
			"statusChangedBy":   currentUser.RealName,
			"statusChangedAt":   now,
			"needCorrectBy":     fmt.Sprintf("请由%s确认是否真正需要变更", correctRole),
		})
		return
	}

	if !canTransition(currentUser.Role, currentStatus, req.TargetStatus) {
		c.JSON(http.StatusForbidden, gin.H{
			"error":       fmt.Sprintf("当前角色[%s]无权从[%s]推进到[%s]", currentUser.Role, statusMap[currentStatus], statusMap[req.TargetStatus]),
			"needRole":    getCorrectRoleForTransition(currentUser.Role, currentStatus, req.TargetStatus),
			"fromStatus":  currentStatus,
			"targetStatus": req.TargetStatus,
		})
		return
	}

	if req.TargetStatus != "rejected" && req.TargetStatus != "conflict" {
		if responsible == "" || deadline == "" || processOpinion == "" {
			missing := []string{}
			if responsible == "" { missing = append(missing, "责任人") }
			if deadline == "" { missing = append(missing, "截止时间") }
			if processOpinion == "" { missing = append(missing, "处理意见") }
			c.JSON(http.StatusBadRequest, gin.H{
				"error":   "推进前必须核验完整信息",
				"missing": missing,
				"hint":    fmt.Sprintf("请由 %s 先补全信息", getRoleForField("responsible")),
			})
			return
		}
	}

	if requiresAuditRemark(currentUser.Role) && req.TargetStatus != "rejected" && req.TargetStatus != "conflict" {
		if req.AuditRemark == "" {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":    "审计备注为必填项",
				"missing":  []string{"auditRemark"},
				"requiredForRole": currentUser.Role,
			})
			return
		}
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	remark := req.Remark
	if req.AuditRemark != "" {
		remark += " 审计备注：" + req.AuditRemark
	}
	if req.ConflictNote != "" {
		remark += " 冲突处理：" + req.ConflictNote
	}

	_, err = DB.Exec(`UPDATE service_orders SET
		status = ?, previous_status = ?, status_changed_by = ?, status_changed_at = ?,
		status_change_reason = ?, audit_remark = ?, correct_role = '', updated_at = ?
		WHERE id = ?`,
		req.TargetStatus, currentStatus, currentUser.RealName, now, remark, req.AuditRemark, now, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	action := fmt.Sprintf("状态变更[%s→%s]", statusMap[currentStatus], statusMap[req.TargetStatus])
	addTrack(strToInt64(id), action, currentStatus, req.TargetStatus, currentUser.RealName, currentUser.Role, remark)

	c.JSON(http.StatusOK, gin.H{
		"message":  "状态更新成功",
		"previous": currentStatus,
		"current":  req.TargetStatus,
	})
}

func batchUpdateStatusHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	var req struct {
		IDs          []int64 `json:"ids"`
		TargetStatus string  `json:"targetStatus"`
		Remark       string  `json:"remark"`
		AuditRemark  string  `json:"auditRemark"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if len(req.IDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择要批量推进的服务单"})
		return
	}

	if requiresAuditRemark(currentUser.Role) && req.TargetStatus != "rejected" && req.TargetStatus != "conflict" {
		if req.AuditRemark == "" {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":    "审计备注为必填项",
				"missing":  []string{"auditRemark"},
				"requiredForRole": currentUser.Role,
			})
			return
		}
	}

	successIDs := []int64{}
	failList := []gin.H{}

	for _, id := range req.IDs {
		var currentStatus, currentClinic, responsible, deadline, processOpinion, orderNo string
		err := DB.QueryRow(`
			SELECT status, COALESCE(clinic,''), COALESCE(responsible,''), COALESCE(deadline,''), COALESCE(process_opinion,''), COALESCE(order_no,'')
			FROM service_orders WHERE id = ?
		`, id).Scan(&currentStatus, &currentClinic, &responsible, &deadline, &processOpinion, &orderNo)

		if err != nil {
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, '', '', 0, '', ?, 'not_found')`,
				id, "", req.TargetStatus, currentUser.RealName, currentUser.Role, "记录不存在", req.AuditRemark)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          "记录不存在",
				"correctRole":    "",
				"previousStatus": "",
				"preserved":      false,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "not_found",
			})
			continue
		}

		if currentStatus == req.TargetStatus {
			correctRole := getCorrectRoleForConflict(currentUser.Role, currentStatus)
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, '', ?, 1, ?, ?, 'status_conflict')`,
				id, orderNo, req.TargetStatus, currentUser.RealName, currentUser.Role,
				"状态冲突，目标状态与当前状态相同，保留原值", correctRole, currentStatus, req.AuditRemark)
			DB.Exec("UPDATE service_orders SET previous_status = ?, correct_role = ?, status_changed_by = ?, status_change_reason = ?, updated_at = ? WHERE id = ?",
				currentStatus, correctRole, currentUser.RealName, "状态冲突：目标与当前相同，保留原值", time.Now().Format("2006-01-02 15:04:05"), id)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          "状态冲突，目标与当前相同，保留原值",
				"current":        currentStatus,
				"currentLabel":   statusMap[currentStatus],
				"preserved":      true,
				"correctRole":    correctRole,
				"previousStatus": currentStatus,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "status_conflict",
			})
			continue
		}

		if isClinicBoundRole(currentUser.Role) && currentUser.Clinic != currentClinic {
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, '', 'admin', 0, ?, ?, 'clinic_restrict')`,
				id, orderNo, req.TargetStatus, currentUser.RealName, currentUser.Role,
				fmt.Sprintf("门店限制：仅能处理[%s]门店，该订单属于[%s]", currentUser.Clinic, currentClinic),
				currentStatus, req.AuditRemark)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          fmt.Sprintf("门店限制：仅能处理[%s]，该订单属于[%s]", currentUser.Clinic, currentClinic),
				"correctRole":    "admin",
				"previousStatus": currentStatus,
				"preserved":      false,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "clinic_restrict",
			})
			continue
		}

		if !canTransition(currentUser.Role, currentStatus, req.TargetStatus) {
			correctRole := getCorrectRoleForTransition(currentUser.Role, currentStatus, req.TargetStatus)
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, '', ?, 0, ?, ?, 'role_restrict')`,
				id, orderNo, req.TargetStatus, currentUser.RealName, currentUser.Role,
				fmt.Sprintf("角色[%s]无权从[%s]推进到[%s]", currentUser.Role, statusMap[currentStatus], statusMap[req.TargetStatus]),
				correctRole, currentStatus, req.AuditRemark)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          fmt.Sprintf("角色无权从[%s]推进到[%s]", statusMap[currentStatus], statusMap[req.TargetStatus]),
				"current":        currentStatus,
				"currentLabel":   statusMap[currentStatus],
				"correctRole":    correctRole,
				"previousStatus": currentStatus,
				"preserved":      false,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "role_restrict",
			})
			continue
		}

		if req.TargetStatus != "rejected" && (responsible == "" || deadline == "" || processOpinion == "") {
			missing := []string{}
			if responsible == "" { missing = append(missing, "责任人") }
			if deadline == "" { missing = append(missing, "截止时间") }
			if processOpinion == "" { missing = append(missing, "处理意见") }
			correctRole := getRoleForField("responsible")
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'missing_fields')`,
				id, orderNo, req.TargetStatus, currentUser.RealName, currentUser.Role,
				"信息不完整，无法推进", strings.Join(missing, ","), correctRole, currentStatus, req.AuditRemark)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          "信息不完整，无法推进",
				"missing":        missing,
				"needBy":         correctRole,
				"correctRole":    correctRole,
				"previousStatus": currentStatus,
				"preserved":      false,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "missing_fields",
			})
			continue
		}

		now := time.Now().Format("2006-01-02 15:04:05")
		remark := req.Remark
		if req.AuditRemark != "" {
			remark += " 审计备注：" + req.AuditRemark
		}

		_, err = DB.Exec(`UPDATE service_orders SET
			status = ?, previous_status = ?, status_changed_by = ?, status_changed_at = ?,
			status_change_reason = ?, audit_remark = ?, correct_role = '', updated_at = ?
			WHERE id = ?`,
			req.TargetStatus, currentStatus, currentUser.RealName, now, remark, req.AuditRemark, now, id)
		if err != nil {
			DB.Exec(`INSERT INTO batch_advance_failures
				(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type)
				VALUES (?, ?, ?, ?, ?, ?, '', '', 0, ?, ?, 'db_error')`,
				id, orderNo, req.TargetStatus, currentUser.RealName, currentUser.Role, err.Error(), currentStatus, req.AuditRemark)
			failList = append(failList, gin.H{
				"id":             id,
				"error":          err.Error(),
				"correctRole":    "",
				"previousStatus": currentStatus,
				"preserved":      false,
				"auditRemark":    req.AuditRemark,
				"reasonType":     "db_error",
			})
			continue
		}

		action := fmt.Sprintf("批量状态变更[%s→%s]", statusMap[currentStatus], statusMap[req.TargetStatus])
		addTrack(id, action, currentStatus, req.TargetStatus, currentUser.RealName, currentUser.Role, remark)
		successIDs = append(successIDs, id)
	}

	c.JSON(http.StatusOK, gin.H{
		"message":     fmt.Sprintf("批量推进完成：成功%d条，失败%d条", len(successIDs), len(failList)),
		"successIds":  successIDs,
		"successCount": len(successIDs),
		"failures":    failList,
		"failCount":   len(failList),
	})
}

func deleteServiceOrderHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)
	if currentUser.Role != "admin" {
		c.JSON(http.StatusForbidden, gin.H{"error": "仅系统管理员可删除"})
		return
	}
	id := c.Param("id")
	_, err := DB.Exec("DELETE FROM service_orders WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

func checkConflictHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	auditRemarkRequired := requiresAuditRemark(currentUser.Role)

	statusFlow := []gin.H{}
	for role, transitions := range roleStatusTransitions {
		for from, tos := range transitions {
			for _, to := range tos {
				statusFlow = append(statusFlow, gin.H{
					"from": from,
					"to":   to,
					"by":   role,
				})
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"rules": []gin.H{
			{"field": "responsible", "required": true, "role": "门店经理/系统管理员", "label": "责任人"},
			{"field": "deadline", "required": true, "role": "门店经理/责任人", "label": "截止时间"},
			{"field": "processOpinion", "required": true, "role": "处理人", "label": "处理意见"},
			{"field": "auditRemark", "required": auditRemarkRequired, "role": "审计/财务", "label": "审计备注", "requiredForRole": func() []string {
				if auditRemarkRequired {
					return []string{"finance", "auditor"}
				}
				return []string{}
			}()},
		},
		"statusFlow": statusFlow,
	})
}

func getStatusOptionsHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)
	currentStatus := c.Query("currentStatus")

	options := []gin.H{}

	if currentStatus != "" {
		transitions, ok := roleStatusTransitions[currentUser.Role]
		if ok {
			targets, ok2 := transitions[currentStatus]
			if ok2 {
				for _, t := range targets {
					options = append(options, gin.H{"value": t, "label": statusMap[t]})
				}
			}
		}
	} else {
		allowed := roleStatusRules[currentUser.Role]
		if currentUser.Role == "admin" {
			allowed = []string{
				"pending_import", "pending_verify", "pending_audit", "pending_process",
				"processing", "pending_followup", "completed", "rejected", "conflict",
			}
		}
		for _, s := range allowed {
			options = append(options, gin.H{"value": s, "label": statusMap[s]})
		}
	}

	c.JSON(http.StatusOK, options)
}

func inferReasonType(preserved int, errorReason string) string {
	if preserved == 1 {
		return "status_conflict"
	}
	if strings.Contains(errorReason, "门店限制") {
		return "clinic_restrict"
	}
	if strings.Contains(errorReason, "无权") {
		return "role_restrict"
	}
	if strings.Contains(errorReason, "不完整") || strings.Contains(errorReason, "缺少") {
		return "missing_fields"
	}
	if strings.Contains(errorReason, "不存在") {
		return "not_found"
	}
	return "other"
}

func listBatchAdvanceFailuresHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	if currentUser.Role != "admin" && currentUser.Role != "auditor" && currentUser.Role != "finance" && currentUser.Role != "clinic_manager" {
		c.JSON(http.StatusForbidden, gin.H{"error": "无权查看批量推进失败记录"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	roleFilter := c.Query("role")
	orderFilter := c.Query("orderNo")
	reasonTypeFilter := c.Query("reasonType")
	correctRoleFilter := c.Query("correctRole")

	query := `SELECT id, service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, COALESCE(reason_type,''), created_at
		FROM batch_advance_failures WHERE 1=1`
	countQuery := `SELECT COUNT(*) FROM batch_advance_failures WHERE 1=1`
	var args []interface{}

	if roleFilter != "" {
		query += " AND operator_role = ?"
		countQuery += " AND operator_role = ?"
		args = append(args, roleFilter)
	}
	if orderFilter != "" {
		query += " AND order_no LIKE ?"
		countQuery += " AND order_no LIKE ?"
		args = append(args, "%"+orderFilter+"%")
	}
	if reasonTypeFilter != "" {
		if reasonTypeFilter == "role_restrict" {
			query += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND error_reason LIKE '%无权%'))"
			countQuery += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND error_reason LIKE '%无权%'))"
		} else if reasonTypeFilter == "clinic_restrict" {
			query += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND error_reason LIKE '%门店%'))"
			countQuery += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND error_reason LIKE '%门店%'))"
		} else if reasonTypeFilter == "status_conflict" {
			query += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND preserved = 1))"
			countQuery += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND preserved = 1))"
		} else if reasonTypeFilter == "missing_fields" {
			query += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND (error_reason LIKE '%不完整%' OR error_reason LIKE '%缺少%')))"
			countQuery += " AND (COALESCE(reason_type,'') = ? OR (COALESCE(reason_type,'') = '' AND (error_reason LIKE '%不完整%' OR error_reason LIKE '%缺少%')))"
		} else {
			query += " AND COALESCE(reason_type,'') = ?"
			countQuery += " AND COALESCE(reason_type,'') = ?"
		}
		args = append(args, reasonTypeFilter)
	}
	if correctRoleFilter != "" {
		query += " AND correct_role = ?"
		countQuery += " AND correct_role = ?"
		args = append(args, correctRoleFilter)
	}

	var total int
	countArgs := append([]interface{}(nil), args...)
	DB.QueryRow(countQuery, countArgs...).Scan(&total)

	query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
	offset := (page - 1) * pageSize
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			fID            int64
			serviceOrderID int64
			orderNo        string
			targetStatus   string
			operator       string
			operatorRole   string
			errorReason    string
			missingFields  sql.NullString
			correctRole    sql.NullString
			preserved      int
			previousStatus sql.NullString
			auditRemarkVal sql.NullString
			reasonTypeVal  sql.NullString
			createdAt      string
		)
		rows.Scan(&fID, &serviceOrderID, &orderNo, &targetStatus, &operator, &operatorRole,
			&errorReason, &missingFields, &correctRole, &preserved, &previousStatus, &auditRemarkVal, &reasonTypeVal, &createdAt)

		rt := reasonTypeVal.String
		if rt == "" {
			rt = inferReasonType(preserved, errorReason)
		}

		list = append(list, gin.H{
			"id":             fID,
			"serviceOrderId": serviceOrderID,
			"orderNo":        orderNo,
			"targetStatus":   targetStatus,
			"targetLabel":    statusMap[targetStatus],
			"operator":       operator,
			"operatorRole":   operatorRole,
			"errorReason":    errorReason,
			"missingFields":  missingFields.String,
			"correctRole":    correctRole.String,
			"preserved":      preserved == 1,
			"previousStatus": previousStatus.String,
			"auditRemark":    auditRemarkVal.String,
			"reasonType":     rt,
			"createdAt":      formatTime(createdAt),
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"list":     list,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

func getServiceTypesHandler(c *gin.Context) {
	types := []gin.H{
		{"value": "储值充值", "category": "财务类", "evidence": "储值凭证"},
		{"value": "洁牙服务", "category": "常规服务", "evidence": "服务确认单"},
		{"value": "补牙治疗", "category": "治疗类", "evidence": "病历+收费凭证"},
		{"value": "正畸服务", "category": "矫正类", "evidence": "方案+病历"},
		{"value": "种植牙", "category": "手术类", "evidence": "手术记录+影像"},
		{"value": "美白服务", "category": "美容类", "evidence": "前后对比照"},
		{"value": "根管治疗", "category": "治疗类", "evidence": "病历+影像"},
		{"value": "儿童齿科", "category": "儿牙", "evidence": "家长签字单"},
	}
	c.JSON(http.StatusOK, types)
}

func getRoleForStatus(status string) string {
	switch status {
	case "pending_verify", "pending_followup", "processing":
		return "导诊护士/门店经理"
	case "pending_audit":
		return "财务/审计员"
	case "pending_process":
		return "审计员/门店经理"
	case "completed", "rejected", "conflict":
		return "审计员/系统管理员"
	}
	return "系统管理员"
}

func getRoleForField(field string) string {
	switch field {
	case "responsible":
		return "门店经理分配责任人"
	case "deadline":
		return "责任人设定截止时间"
	case "processOpinion":
		return "处理人填写处理意见"
	case "auditRemark":
		return "财务/审计员填写审计备注"
	}
	return "相关责任人"
}

func strToInt64(s string) int64 {
	n, _ := strconv.ParseInt(s, 10, 64)
	return n
}
