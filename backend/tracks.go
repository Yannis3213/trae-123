package main

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

func TrackRoutes(r *gin.RouterGroup) {
	tracks := r.Group("/tracks")
	tracks.Use(authMiddleware)
	{
		tracks.GET("", listTracksHandler)
		tracks.POST("", addTrackHandler)
	}
}

func addTrack(orderID int64, action, fromStatus, toStatus, operator, operatorRole, remark string) {
	DB.Exec(`
		INSERT INTO process_tracks (service_order_id, action, from_status, to_status, operator, operator_role, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, orderID, action, fromStatus, toStatus, operator, operatorRole, remark)
}

func getTracksByOrderID(orderID int64) []gin.H {
	rows, err := DB.Query(`
		SELECT id, service_order_id, action, from_status, to_status, operator, operator_role, remark, created_at
		FROM process_tracks WHERE service_order_id = ? ORDER BY id DESC
	`, orderID)
	if err != nil {
		return []gin.H{}
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id           int64
			soID         int64
			action       string
			fromStatus   string
			toStatus     string
			operator     string
			operatorRole string
			remark       string
			createdAt    string
		)
		rows.Scan(&id, &soID, &action, &fromStatus, &toStatus, &operator, &operatorRole, &remark, &createdAt)
		list = append(list, gin.H{
			"id":           id,
			"serviceOrderId": soID,
			"action":       action,
			"fromStatus":   fromStatus,
			"fromStatusLabel": statusMap[fromStatus],
			"toStatus":     toStatus,
			"toStatusLabel": statusMap[toStatus],
			"operator":     operator,
			"operatorRole": operatorRole,
			"operatorRoleLabel": roleMap[operatorRole],
			"remark":       remark,
			"createdAt":    formatTime(createdAt),
		})
	}
	return list
}

func listTracksHandler(c *gin.Context) {
	orderIDStr := c.Query("serviceOrderId")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "100"))

	query := `
		SELECT id, service_order_id, action, from_status, to_status, operator, operator_role, remark, created_at
		FROM process_tracks WHERE 1=1
	`
	countQuery := "SELECT COUNT(*) FROM process_tracks WHERE 1=1"
	var args []interface{}

	if orderIDStr != "" {
		query += " AND service_order_id = ?"
		countQuery += " AND service_order_id = ?"
		id, _ := strconv.ParseInt(orderIDStr, 10, 64)
		args = append(args, id)
	}

	var total int
	DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " ORDER BY id DESC LIMIT ? OFFSET ?"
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
			id           int64
			soID         int64
			action       string
			fromStatus   string
			toStatus     string
			operator     string
			operatorRole string
			remark       string
			createdAt    string
		)
		rows.Scan(&id, &soID, &action, &fromStatus, &toStatus, &operator, &operatorRole, &remark, &createdAt)
		list = append(list, gin.H{
			"id":                  id,
			"serviceOrderId":      soID,
			"action":              action,
			"fromStatus":          fromStatus,
			"fromStatusLabel":     statusMap[fromStatus],
			"toStatus":            toStatus,
			"toStatusLabel":       statusMap[toStatus],
			"operator":            operator,
			"operatorRole":        operatorRole,
			"operatorRoleLabel":   roleMap[operatorRole],
			"remark":              remark,
			"createdAt":           formatTime(createdAt),
		})
	}
	c.JSON(http.StatusOK, gin.H{"list": list, "total": total, "page": page, "pageSize": pageSize})
}

func addTrackHandler(c *gin.Context) {
	user, _ := c.Get("user")
	currentUser := user.(*UserInfo)

	var req struct {
		ServiceOrderID int64  `json:"serviceOrderId"`
		Action         string `json:"action"`
		FromStatus     string `json:"fromStatus"`
		ToStatus       string `json:"toStatus"`
		Remark         string `json:"remark"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	addTrack(req.ServiceOrderID, req.Action, req.FromStatus, req.ToStatus,
		currentUser.RealName, currentUser.Role, req.Remark)
	c.JSON(http.StatusOK, gin.H{"message": "轨迹已记录"})
}
