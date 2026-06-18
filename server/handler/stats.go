package handler

import (
	"encoding/json"
	"net/http"

	"guide-dispatch-server/model"
	"guide-dispatch-server/service"
)

type StatsHandler struct {
	svc *service.Service
}

func NewStatsHandler(svc *service.Service) *StatsHandler {
	return &StatsHandler{svc: svc}
}

func (h *StatsHandler) GetStats(w http.ResponseWriter, r *http.Request) {
	stats, err := h.svc.GetStats()
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to get stats"))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stats)
}
