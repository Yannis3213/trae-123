package handler

import (
	"encoding/json"
	"net/http"

	"guide-dispatch-server/middleware"
	"guide-dispatch-server/model"
	"guide-dispatch-server/service"
)

type AuthHandler struct {
	svc *service.Service
}

func NewAuthHandler(svc *service.Service) *AuthHandler {
	return &AuthHandler{svc: svc}
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req model.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid request body"))
		return
	}

	user, err := h.svc.Login(req.Username, req.Password)
	if err != nil {
		model.WriteJSONError(w, model.NewAuthErrorResponse("invalid credentials"))
		return
	}

	token, err := middleware.GenerateToken(user.ID, user.Role)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to generate token"))
		return
	}

	resp := model.LoginResponse{
		Token: token,
		User:  *user,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *AuthHandler) GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	user, err := h.svc.GetUserByID(claims.UserID)
	if err != nil {
		model.WriteJSONError(w, model.NewNotFoundResponse("user not found"))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(user)
}
