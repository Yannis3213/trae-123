package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"gas-repair-backend/middleware"
	"gas-repair-backend/models"
)

type NotificationHandler struct {
	DB *sql.DB
}

func (h *NotificationHandler) List(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil {
		writeError(w, 401, "未认证")
		return
	}

	rows, err := h.DB.Query(
		"SELECT id, user_id, order_id, type, message, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC",
		user.ID,
	)
	if err != nil {
		writeError(w, 500, "查询失败")
		return
	}
	defer rows.Close()

	var notifications []models.Notification
	for rows.Next() {
		var n models.Notification
		rows.Scan(&n.ID, &n.UserID, &n.OrderID, &n.Type, &n.Message, &n.IsRead, &n.CreatedAt)
		notifications = append(notifications, n)
	}

	if notifications == nil {
		notifications = []models.Notification{}
	}

	writeSuccess(w, notifications)
}

func (h *NotificationHandler) MarkRead(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil {
		writeError(w, 401, "未认证")
		return
	}

	pathParts := strings.Split(r.URL.Path, "/")
	if len(pathParts) < 4 {
		writeError(w, 400, "无效的请求路径")
		return
	}

	notificationID, err := strconv.ParseInt(pathParts[len(pathParts)-2], 10, 64)
	if err != nil {
		writeError(w, 400, "无效的通知ID")
		return
	}

	result, err := h.DB.Exec(
		"UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
		notificationID, user.ID,
	)
	if err != nil {
		writeError(w, 500, "操作失败")
		return
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		writeError(w, 404, "通知不存在")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": notificationID, "is_read": 1})
}

func (h *NotificationHandler) ListJSON(w http.ResponseWriter, r *http.Request) {
	h.List(w, r)
}

func (h *NotificationHandler) MarkReadJSON(w http.ResponseWriter, r *http.Request) {
	h.MarkRead(w, r)
}

func writeNotificationSuccess(w http.ResponseWriter, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(models.APIResponse{Code: 0, Message: "success", Data: data})
}
