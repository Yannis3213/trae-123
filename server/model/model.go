package model

import (
	"encoding/json"
	"net/http"
	"time"
)

type FieldError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

type ValidationError struct {
	Errors []FieldError `json:"errors"`
}

func (e *ValidationError) Error() string {
	if len(e.Errors) == 0 {
		return "validation failed"
	}
	return e.Errors[0].Message
}

type User struct {
	ID           int64  `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
	DisplayName  string `json:"display_name"`
	Role         string `json:"role"`
}

type GuideDispatch struct {
	ID            int64     `json:"id"`
	GroupNo       string    `json:"group_no"`
	GuideName     string    `json:"guide_name"`
	GuidePhone    string    `json:"guide_phone"`
	RouteName     string    `json:"route_name"`
	DepartureDate string    `json:"departure_date"`
	ReturnDate    string    `json:"return_date"`
	TouristCount  int       `json:"tourist_count"`
	Status        string    `json:"status"`
	ExpiryStatus  string    `json:"expiry_status"`
	DueDate       string    `json:"due_date"`
	CurrentStage  string    `json:"current_stage"`
	CreatedBy     int64     `json:"created_by"`
	CreatedByName string    `json:"created_by_name"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type DispatchInfo struct {
	ID             int64  `json:"id"`
	DispatchID     int64  `json:"dispatch_id"`
	GuideIDCard    string `json:"guide_id_card"`
	GuideLicenseNo string `json:"guide_license_no"`
	DispatchDate   string `json:"dispatch_date"`
	DispatchRemark string `json:"dispatch_remark"`
}

type ItineraryConfirmation struct {
	ID                 int64  `json:"id"`
	DispatchID         int64  `json:"dispatch_id"`
	ConfirmationDate   string `json:"confirmation_date"`
	ConfirmedBy        string `json:"confirmed_by"`
	ConfirmationRemark string `json:"confirmation_remark"`
	IsConfirmed        bool   `json:"is_confirmed"`
}

type PostEvaluation struct {
	ID                int64  `json:"id"`
	DispatchID        int64  `json:"dispatch_id"`
	EvaluationScore   int    `json:"evaluation_score"`
	EvaluationContent string `json:"evaluation_content"`
	Evaluator         string `json:"evaluator"`
	EvaluationDate    string `json:"evaluation_date"`
}

type Attachment struct {
	ID         int64     `json:"id"`
	DispatchID int64     `json:"dispatch_id"`
	FileName   string    `json:"file_name"`
	FilePath   string    `json:"file_path"`
	FileSize   int64     `json:"file_size"`
	UploadedBy int64     `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type AuditTrail struct {
	ID           int64     `json:"id"`
	DispatchID   int64     `json:"dispatch_id"`
	Operator     string    `json:"operator"`
	OperatorRole string    `json:"operator_role"`
	Action       string    `json:"action"`
	Detail       string    `json:"detail"`
	CreatedAt    time.Time `json:"created_at"`
}

type DispatchDetail struct {
	GuideDispatch         GuideDispatch          `json:"guide_dispatch"`
	DispatchInfo          DispatchInfo           `json:"dispatch_info"`
	ItineraryConfirmation *ItineraryConfirmation `json:"itinerary_confirmation"`
	PostEvaluation        *PostEvaluation        `json:"post_evaluation"`
	Attachments           []Attachment           `json:"attachments"`
	AuditTrails           []AuditTrail           `json:"audit_trails"`
}

type DispatchListQuery struct {
	Status       string `json:"status"`
	ExpiryStatus string `json:"expiry_status"`
	GuideName    string `json:"guide_name"`
	GroupNo      string `json:"group_no"`
	DateFrom     string `json:"date_from"`
	DateTo       string `json:"date_to"`
	Page         int    `json:"page"`
	PageSize     int    `json:"page_size"`
}

type BatchRequest struct {
	IDs    []int64 `json:"ids"`
	Reason string  `json:"reason,omitempty"`
}

type BatchResult struct {
	ID      int64  `json:"id"`
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type ReviewRequest struct {
	Passed bool   `json:"passed"`
	Remark string `json:"remark,omitempty"`
}

type ConfirmRequest struct {
	Passed bool   `json:"passed"`
	Remark string `json:"remark,omitempty"`
}

type ReturnRequest struct {
	Reason string `json:"reason"`
}

type CreateDispatchRequest struct {
	GroupNo        string `json:"group_no"`
	GuideName      string `json:"guide_name"`
	GuidePhone     string `json:"guide_phone"`
	RouteName      string `json:"route_name"`
	DepartureDate  string `json:"departure_date"`
	ReturnDate     string `json:"return_date"`
	TouristCount   int    `json:"tourist_count"`
	DueDate        string `json:"due_date"`
	GuideIDCard    string `json:"guide_id_card"`
	GuideLicenseNo string `json:"guide_license_no"`
	DispatchDate   string `json:"dispatch_date"`
	DispatchRemark string `json:"dispatch_remark"`
}

type UpdateDispatchRequest struct {
	GroupNo        *string `json:"group_no"`
	GuideName      *string `json:"guide_name"`
	GuidePhone     *string `json:"guide_phone"`
	RouteName      *string `json:"route_name"`
	DepartureDate  *string `json:"departure_date"`
	ReturnDate     *string `json:"return_date"`
	TouristCount   *int    `json:"tourist_count"`
	DueDate        *string `json:"due_date"`
	GuideIDCard    *string `json:"guide_id_card"`
	GuideLicenseNo *string `json:"guide_license_no"`
	DispatchDate   *string `json:"dispatch_date"`
	DispatchRemark *string `json:"dispatch_remark"`
}

type StatsResponse struct {
	Total             int `json:"total"`
	PendingCorrection int `json:"pending_correction"`
	UnderReview       int `json:"under_review"`
	Completed         int `json:"completed"`
	Normal            int `json:"normal"`
	Approaching       int `json:"approaching"`
	Overdue           int `json:"overdue"`
}

type Claims struct {
	UserID int64  `json:"user_id"`
	Role   string `json:"role"`
}

type ErrorResponse struct {
	Code    int          `json:"code"`
	Error   string       `json:"error"`
	Type    string       `json:"type"`
	Errors  []FieldError `json:"errors,omitempty"`
	Message string       `json:"message,omitempty"`
}

const (
	ErrTypeValidation = "validation_error"
	ErrTypeAuth       = "auth_error"
	ErrTypePermission = "permission_error"
	ErrTypeState      = "state_conflict"
	ErrTypeNotFound   = "not_found"
	ErrTypeInternal   = "internal_error"
	ErrTypeBusiness   = "business_error"
)

func NewValidationErrorResponse(errors []FieldError) *ErrorResponse {
	return &ErrorResponse{
		Code:   http.StatusBadRequest,
		Error:  "validation failed",
		Type:   ErrTypeValidation,
		Errors: errors,
	}
}

func NewAuthErrorResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusUnauthorized,
		Error:   "unauthorized",
		Type:    ErrTypeAuth,
		Message: msg,
	}
}

func NewPermissionErrorResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusForbidden,
		Error:   "permission denied",
		Type:    ErrTypePermission,
		Message: msg,
	}
}

func NewStateConflictResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusConflict,
		Error:   "state conflict",
		Type:    ErrTypeState,
		Message: msg,
	}
}

func NewBusinessErrorResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusBadRequest,
		Error:   "bad request",
		Type:    ErrTypeBusiness,
		Message: msg,
	}
}

func NewNotFoundResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusNotFound,
		Error:   "not found",
		Type:    ErrTypeNotFound,
		Message: msg,
	}
}

func NewInternalErrorResponse(msg string) *ErrorResponse {
	return &ErrorResponse{
		Code:    http.StatusInternalServerError,
		Error:   "internal error",
		Type:    ErrTypeInternal,
		Message: msg,
	}
}

func WriteJSONError(w http.ResponseWriter, resp *ErrorResponse) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.Code)
	json.NewEncoder(w).Encode(resp)
}
