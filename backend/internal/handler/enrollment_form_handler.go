package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	"training-enrollment-backend/internal/model"
	"training-enrollment-backend/internal/service"
)

type EnrollmentFormHandler struct {
	formService *service.EnrollmentFormService
	authService *service.AuthService
}

func NewEnrollmentFormHandler() *EnrollmentFormHandler {
	return &EnrollmentFormHandler{
		formService: service.NewEnrollmentFormService(),
		authService: service.NewAuthService(),
	}
}

func (h *EnrollmentFormHandler) getCurrentUser(r *http.Request) *model.User {
	token := r.Header.Get("Authorization")
	if token == "" {
		token = r.URL.Query().Get("token")
	}
	if strings.HasPrefix(token, "Bearer ") {
		token = strings.TrimPrefix(token, "Bearer ")
	}

	if token == "" {
		return nil
	}

	parts := strings.Split(token, "_")
	if len(parts) >= 3 {
		username := parts[1]
		user, err := h.authService.GetUserByUsername(username)
		if err == nil {
			return user
		}
	}
	return nil
}

func (h *EnrollmentFormHandler) GetList(w http.ResponseWriter, r *http.Request) {
	status := r.URL.Query().Get("status")
	groupType := r.URL.Query().Get("group_type")
	role := r.URL.Query().Get("role")

	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 20
	}

	result, err := h.formService.GetList(role, status, groupType, page, pageSize)
	if err != nil {
		respondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, result)
}

func (h *EnrollmentFormHandler) GetByID(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	form, err := h.formService.GetByID(id)
	if err != nil {
		respondError(w, http.StatusNotFound, "表单不存在")
		return
	}

	respondJSON(w, http.StatusOK, form)
}

func (h *EnrollmentFormHandler) Create(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	var req model.EnrollmentFormCreate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	form, err := h.formService.Create(user, &req)
	if err != nil {
		respondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

func (h *EnrollmentFormHandler) Update(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	var req model.EnrollmentFormUpdate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	form, err := h.formService.Update(id, user, &req)
	if err != nil {
		respondError(w, http.StatusBadRequest, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

func (h *EnrollmentFormHandler) Submit(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	form, err := h.formService.Submit(id, user)
	if err != nil {
		respondError(w, http.StatusBadRequest, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

type actionRequest struct {
	Remark string `json:"remark"`
}

func (h *EnrollmentFormHandler) Approve(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	var req actionRequest
	json.NewDecoder(r.Body).Decode(&req)

	form, err := h.formService.Approve(id, user, req.Remark)
	if err != nil {
		respondError(w, http.StatusBadRequest, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

func (h *EnrollmentFormHandler) Reject(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	var req actionRequest
	json.NewDecoder(r.Body).Decode(&req)

	form, err := h.formService.Reject(id, user, req.Remark)
	if err != nil {
		respondError(w, http.StatusBadRequest, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

func (h *EnrollmentFormHandler) Archive(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	form, err := h.formService.Archive(id, user)
	if err != nil {
		respondError(w, http.StatusBadRequest, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, form)
}

type BatchArchiveResult struct {
	Success int                      `json:"success"`
	Failed  int                      `json:"failed"`
	Total   int                      `json:"total"`
	Items   []BatchArchiveResultItem `json:"items"`
}

type BatchArchiveResultItem struct {
	ID      int64  `json:"id"`
	FormNo  string `json:"formNo"`
	Success bool   `json:"success"`
	Message string `json:"message"`
}

func (h *EnrollmentFormHandler) BatchArchive(w http.ResponseWriter, r *http.Request) {
	user := h.getCurrentUser(r)
	if user == nil {
		respondError(w, http.StatusUnauthorized, "请先登录")
		return
	}

	var req model.BatchArchiveRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	result := BatchArchiveResult{
		Success: 0,
		Failed:  0,
		Total:   len(req.IDs),
		Items:   []BatchArchiveResultItem{},
	}

	for _, id := range req.IDs {
		form, err := h.formService.GetByID(id)
		if err != nil {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  "",
				Success: false,
				Message: "单据不存在",
			})
			continue
		}
		if form.Status != "pending_review" {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  form.FormNo,
				Success: false,
				Message: "只有待复核状态可以归档",
			})
			continue
		}

		_, err = h.formService.Archive(id, user)
		if err != nil {
			result.Failed++
			result.Items = append(result.Items, BatchArchiveResultItem{
				ID:      id,
				FormNo:  form.FormNo,
				Success: false,
				Message: err.Error(),
			})
			continue
		}

		result.Success++
		result.Items = append(result.Items, BatchArchiveResultItem{
			ID:      id,
			FormNo:  form.FormNo,
			Success: true,
			Message: "归档成功",
		})
	}

	respondJSON(w, http.StatusOK, result)
}

func (h *EnrollmentFormHandler) GetAuditLogs(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := service.ParseID(idStr)
	if err != nil {
		respondError(w, http.StatusBadRequest, "无效的ID")
		return
	}

	logs, err := h.formService.GetAuditLogs(id)
	if err != nil {
		respondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, logs)
}

func (h *EnrollmentFormHandler) GetStatistics(w http.ResponseWriter, r *http.Request) {
	stats, err := h.formService.GetStatistics()
	if err != nil {
		respondError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondJSON(w, http.StatusOK, stats)
}
