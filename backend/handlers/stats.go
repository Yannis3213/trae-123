package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"gas-repair-backend/models"
)

type StatsHandler struct {
	DB *sql.DB
}

func (h *StatsHandler) Stats(w http.ResponseWriter, r *http.Request) {
	stats := models.StatsResponse{
		ByStatus:  make(map[string]int),
		ByUrgency: make(map[string]int),
	}

	statusRows, err := h.DB.Query("SELECT status, COUNT(*) FROM repair_orders GROUP BY status")
	if err == nil {
		defer statusRows.Close()
		for statusRows.Next() {
			var status string
			var count int
			statusRows.Scan(&status, &count)
			stats.ByStatus[status] = count
		}
	}

	urgencyRows, err := h.DB.Query("SELECT urgency, COUNT(*) FROM repair_orders GROUP BY urgency")
	if err == nil {
		defer urgencyRows.Close()
		for urgencyRows.Next() {
			var urgency string
			var count int
			urgencyRows.Scan(&urgency, &count)
			stats.ByUrgency[urgency] = count
		}
	}

	h.DB.QueryRow("SELECT COUNT(*) FROM repair_orders WHERE is_overdue = 1").Scan(&stats.OverdueCount)
	h.DB.QueryRow("SELECT COUNT(*) FROM repair_orders WHERE evidence_missing = 1").Scan(&stats.EvidenceMissing)
	h.DB.QueryRow("SELECT COUNT(*) FROM repair_orders").Scan(&stats.Total)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(models.APIResponse{Code: 0, Message: "success", Data: stats})
}
