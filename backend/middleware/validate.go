package middleware

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"gas-repair-backend/models"
)

func ValidateStatusTransition(db *sql.DB) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			next.ServeHTTP(w, r)
		})
	}
}

func ValidateVersion(db *sql.DB, orderID int64, requestVersion int) *models.APIError {
	var currentVersion int
	err := db.QueryRow("SELECT version FROM repair_orders WHERE id = ?", orderID).Scan(&currentVersion)
	if err != nil {
		return &models.APIError{Code: 404, Message: "工单不存在"}
	}
	if requestVersion != currentVersion {
		return &models.APIError{Code: 409, Message: "数据已被其他用户修改，请刷新后重试", ErrorCode: "DUPLICATE_SUBMIT"}
	}
	return nil
}

func ValidateCrossRole(userRole string, action string) *models.APIError {
	allowed := map[string]map[string]bool{
		"agent": {
			"create":   true,
			"update":   true,
			"correct":  true,
			"dispatch": true,
			"callback": true,
		},
		"supervisor": {
			"review": true,
		},
		"manager": {
			"confirm": true,
		},
	}

	if roleActions, ok := allowed[userRole]; ok {
		if roleActions[action] {
			return nil
		}
	}
	return &models.APIError{Code: 403, Message: "无权执行此操作", ErrorCode: "CROSS_ROLE"}
}

func ValidateStatusFlow(fromStatus, toStatus string) *models.APIError {
	valid := map[string]map[string]bool{
		"待审核": {"审核通过": true, "待审核": true},
		"审核通过": {"已同步": true},
	}

	if transitions, ok := valid[fromStatus]; ok {
		if transitions[toStatus] {
			return nil
		}
	}
	return &models.APIError{Code: 400, Message: "无效的状态流转: " + fromStatus + " -> " + toStatus, ErrorCode: "INVALID_STATUS_TRANSITION"}
}

func WriteValidationError(w http.ResponseWriter, err *models.APIError) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(err.Code)
	json.NewEncoder(w).Encode(err)
}
