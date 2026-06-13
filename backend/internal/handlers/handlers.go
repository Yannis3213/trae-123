package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"water-workorder/internal/middleware"
	"water-workorder/internal/models"
	"water-workorder/internal/services"
)

type AuthHandler struct {
	authService *services.AuthService
}

func NewAuthHandler() *AuthHandler {
	return &AuthHandler{
		authService: services.NewAuthService(),
	}
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	resp, err := h.authService.Login(&req)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusUnauthorized, err.Error(), "LOGIN_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, resp)
}

func (h *AuthHandler) GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	if user == nil {
		middleware.ErrorResponse(w, http.StatusUnauthorized, "用户未登录", "NOT_LOGGED_IN")
		return
	}
	middleware.JSONResponse(w, http.StatusOK, user)
}

type WorkOrderHandler struct {
	woService *services.WorkOrderService
}

func NewWorkOrderHandler() *WorkOrderHandler {
	return &WorkOrderHandler{
		woService: services.NewWorkOrderService(),
	}
}

func (h *WorkOrderHandler) GetList(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	query := models.WorkOrderQuery{}

	if v := r.URL.Query().Get("status"); v != "" {
		query.Status = v
	}
	if v := r.URL.Query().Get("isOverdue"); v != "" {
		b := v == "true"
		query.IsOverdue = &b
	}
	if v := r.URL.Query().Get("isTimeout"); v != "" {
		b := v == "true"
		query.IsTimeout = &b
	}
	if v := r.URL.Query().Get("keyword"); v != "" {
		query.Keyword = v
	}
	if v := r.URL.Query().Get("page"); v != "" {
		if p, err := strconv.Atoi(v); err == nil {
			query.Page = p
		}
	}
	if v := r.URL.Query().Get("pageSize"); v != "" {
		if p, err := strconv.Atoi(v); err == nil {
			query.PageSize = p
		}
	}

	list, total, err := h.woService.GetList(&query, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "QUERY_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, map[string]interface{}{
		"list":  list,
		"total": total,
		"page":  query.Page,
		"pageSize": query.PageSize,
	})
}

func (h *WorkOrderHandler) GetDetail(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	id := chi.URLParam(r, "id")

	wo, err := h.woService.GetDetail(id, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusNotFound, err.Error(), "NOT_FOUND")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, wo)
}

func (h *WorkOrderHandler) Create(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	var req models.WorkOrderCreate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	wo, err := h.woService.Create(&req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "CREATE_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusCreated, wo)
}

func (h *WorkOrderHandler) UpdateReport(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	id := chi.URLParam(r, "id")

	var req models.ReportUpdate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	wo, err := h.woService.UpdateReport(id, &req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, err.Error(), "UPDATE_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, wo)
}

func (h *WorkOrderHandler) UpdateDispatch(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	id := chi.URLParam(r, "id")

	var req models.DispatchUpdate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	wo, err := h.woService.UpdateDispatch(id, &req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, err.Error(), "UPDATE_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, wo)
}

func (h *WorkOrderHandler) UpdateVisit(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	id := chi.URLParam(r, "id")

	var req models.VisitUpdate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	wo, err := h.woService.UpdateVisit(id, &req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, err.Error(), "UPDATE_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, wo)
}

func (h *WorkOrderHandler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	var req models.StatusUpdateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	wo, err := h.woService.UpdateStatus(&req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, err.Error(), "STATUS_UPDATE_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, wo)
}

func (h *WorkOrderHandler) BatchUpdateStatus(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	var req models.BatchStatusRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	result, err := h.woService.BatchUpdateStatus(&req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "BATCH_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, result)
}

func (h *WorkOrderHandler) GetStats(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	stats, err := h.woService.GetStats(user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "STATS_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, stats)
}

type ImportHandler struct {
	importService *services.ImportService
}

func NewImportHandler() *ImportHandler {
	return &ImportHandler{
		importService: services.NewImportService(),
	}
}

func (h *ImportHandler) Import(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	var req models.ImportRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	result, err := h.importService.Import(&req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "IMPORT_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, result)
}

func (h *ImportHandler) GetBatches(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	batches, err := h.importService.GetBatchList(user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "QUERY_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, batches)
}

func (h *ImportHandler) GetLedgers(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	batchID := r.URL.Query().Get("batchId")

	ledgers, err := h.importService.GetLedgerList(batchID, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "QUERY_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, ledgers)
}

func (h *ImportHandler) GetBatchDetail(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())
	batchID := chi.URLParam(r, "id")

	detail, err := h.importService.GetBatchDetail(batchID, user)
	if err != nil {
		if err == sql.ErrNoRows {
			middleware.ErrorResponse(w, http.StatusNotFound, "批次不存在", "BATCH_NOT_FOUND")
			return
		}
		middleware.ErrorResponse(w, http.StatusInternalServerError, err.Error(), "QUERY_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, detail)
}

func (h *ImportHandler) RetryItems(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r.Context())

	var req models.RetryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, "请求参数无效", "INVALID_REQUEST")
		return
	}

	result, err := h.importService.RetryItems(&req, user)
	if err != nil {
		middleware.ErrorResponse(w, http.StatusBadRequest, err.Error(), "RETRY_FAILED")
		return
	}

	middleware.JSONResponse(w, http.StatusOK, result)
}
