package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"guide-dispatch-server/model"
	"guide-dispatch-server/service"

	"github.com/go-chi/chi/v5"
)

type DispatchHandler struct {
	svc *service.Service
}

func NewDispatchHandler(svc *service.Service) *DispatchHandler {
	return &DispatchHandler{svc: svc}
}

func (h *DispatchHandler) ListDispatches(w http.ResponseWriter, r *http.Request) {
	q := model.DispatchListQuery{
		Status:       r.URL.Query().Get("status"),
		ExpiryStatus: r.URL.Query().Get("expiry_status"),
		GuideName:    r.URL.Query().Get("guide_name"),
		GroupNo:      r.URL.Query().Get("group_no"),
		DateFrom:     r.URL.Query().Get("date_from"),
		DateTo:       r.URL.Query().Get("date_to"),
	}

	if pageStr := r.URL.Query().Get("page"); pageStr != "" {
		if v, err := strconv.Atoi(pageStr); err == nil {
			q.Page = v
		}
	}
	if pageSizeStr := r.URL.Query().Get("page_size"); pageSizeStr != "" {
		if v, err := strconv.Atoi(pageSizeStr); err == nil {
			q.PageSize = v
		}
	}

	dispatches, total, err := h.svc.ListDispatches(q)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to list dispatches"))
		return
	}

	if dispatches == nil {
		dispatches = []model.GuideDispatch{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"data":  dispatches,
		"total": total,
		"page":  q.Page,
		"page_size": q.PageSize,
	})
}

func (h *DispatchHandler) GetDispatch(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	detail, err := h.svc.GetDispatchDetail(id)
	if err != nil {
		if strings.Contains(err.Error(), "no rows") {
			model.WriteJSONError(w, model.NewNotFoundResponse("dispatch not found"))
			return
		}
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to get dispatch"))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(detail)
}

func (h *DispatchHandler) CreateDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	var req model.CreateDispatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	id, err := h.svc.CreateDispatch(req, claims.UserID)
	if err != nil {
		if verr, ok := err.(*model.ValidationError); ok {
			model.WriteJSONError(w, model.NewValidationErrorResponse(verr.Errors))
			return
		}
		model.WriteJSONError(w, model.NewPermissionErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"id":      id,
		"message": "dispatch created successfully",
	})
}

func (h *DispatchHandler) UpdateDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	var req model.UpdateDispatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	if err := h.svc.UpdateDispatch(id, req, claims.UserID); err != nil {
		if verr, ok := err.(*model.ValidationError); ok {
			model.WriteJSONError(w, model.NewValidationErrorResponse(verr.Errors))
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "dispatch updated successfully"})
}

func (h *DispatchHandler) SubmitDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	if err := h.svc.SubmitDispatch(id, claims.UserID); err != nil {
		if verr, ok := err.(*model.ValidationError); ok {
			model.WriteJSONError(w, model.NewValidationErrorResponse(verr.Errors))
			return
		}
		if strings.Contains(err.Error(), "only pending_correction") || strings.Contains(err.Error(), "overdue") {
			model.WriteJSONError(w, model.NewStateConflictResponse(err.Error()))
			return
		}
		if strings.Contains(err.Error(), "only ops_specialist") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse(err.Error()))
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "dispatch submitted successfully"})
}

func (h *DispatchHandler) ReviewDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	var req model.ReviewRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	if err := h.svc.ReviewDispatch(id, req, claims.UserID); err != nil {
		if strings.Contains(err.Error(), "only guide_supervisor") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse(err.Error()))
			return
		}
		if strings.Contains(err.Error(), "already been reviewed") || strings.Contains(err.Error(), "only under_review") {
			model.WriteJSONError(w, model.NewStateConflictResponse(err.Error()))
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "dispatch reviewed successfully"})
}

func (h *DispatchHandler) ConfirmDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	var req model.ConfirmRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	if err := h.svc.ConfirmDispatch(id, req, claims.UserID); err != nil {
		if strings.Contains(err.Error(), "only ops_manager") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse(err.Error()))
			return
		}
		if strings.Contains(err.Error(), "evaluation stage") || strings.Contains(err.Error(), "only under_review") {
			model.WriteJSONError(w, model.NewStateConflictResponse(err.Error()))
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "dispatch confirmed successfully"})
}

func (h *DispatchHandler) ReturnDispatch(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	var req model.ReturnRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	if req.Reason == "" {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("reason is required"))
		return
	}

	if err := h.svc.ReturnDispatch(id, req.Reason, claims.UserID); err != nil {
		if strings.Contains(err.Error(), "only under_review") {
			model.WriteJSONError(w, model.NewStateConflictResponse(err.Error()))
			return
		}
		if strings.Contains(err.Error(), "only guide_supervisor") || strings.Contains(err.Error(), "only ops_manager") || strings.Contains(err.Error(), "only ops_specialist") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse(err.Error()))
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse(err.Error()))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "dispatch returned successfully"})
}

func (h *DispatchHandler) BatchSubmit(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	var req model.BatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	results := h.svc.BatchSubmit(req.IDs, claims.UserID)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"results": results,
	})
}

func (h *DispatchHandler) BatchReturn(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	var req model.BatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	results := h.svc.BatchReturn(req.IDs, req.Reason, claims.UserID)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"results": results,
	})
}

func (h *DispatchHandler) GetTrails(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	trails, err := h.svc.GetAuditTrails(id)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to get audit trails"))
		return
	}

	if trails == nil {
		trails = []model.AuditTrail{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"data": trails,
	})
}
