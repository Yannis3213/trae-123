package models

import (
	"strings"
	"time"
)

type User struct {
	ID          int64  `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Role        string `json:"role"`
	CreatedAt   string `json:"created_at"`
}

type WitnessSamplingForm struct {
	ID                 int64  `json:"id"`
	FormNo             string `json:"form_no"`
	ProjectName        string `json:"project_name"`
	SamplingLocation   string `json:"sampling_location"`
	SamplingDate       string `json:"sampling_date"`
	MaterialName       string `json:"material_name"`
	MaterialSpec       string `json:"material_spec"`
	SampleQuantity     string `json:"sample_quantity"`
	SampleUnit         string `json:"sample_unit"`
	Deadline           string `json:"deadline"`
	Status             string `json:"status"`
	CurrentHandlerRole string `json:"current_handler_role"`
	CurrentHandlerID   int64  `json:"current_handler_id"`
	Version            int    `json:"version"`
	ReturnReason       string `json:"return_reason"`
	CreatedBy          int64  `json:"created_by"`
	CreatedAt          string `json:"created_at"`
	UpdatedAt          string `json:"updated_at"`
	OverdueLevel       string `json:"overdue_level,omitempty"`
	CurrentHandlerName string `json:"current_handler_name,omitempty"`
	OverdueResponsible string `json:"overdue_responsible,omitempty"`
}

type MaterialWitness struct {
	ID            int64  `json:"id"`
	FormID        int64  `json:"form_id"`
	WitnessMethod string `json:"witness_method"`
	WitnessResult string `json:"witness_result"`
	WitnessPerson string `json:"witness_person"`
	WitnessDate   string `json:"witness_date"`
	Description   string `json:"description"`
	CreatedAt     string `json:"created_at"`
}

type TestingRegistration struct {
	ID                 int64  `json:"id"`
	FormID             int64  `json:"form_id"`
	TestItem           string `json:"test_item"`
	TestStandard       string `json:"test_standard"`
	TestInstitution    string `json:"test_institution"`
	SentDate           string `json:"sent_date"`
	ExpectedReturnDate string `json:"expected_return_date"`
	SampleCondition    string `json:"sample_condition"`
	Description        string `json:"description"`
	CreatedAt          string `json:"created_at"`
}

type ReportRecovery struct {
	ID          int64  `json:"id"`
	FormID      int64  `json:"form_id"`
	ReportNo    string `json:"report_no"`
	ReportDate  string `json:"report_date"`
	TestResult  string `json:"test_result"`
	Conclusion  string `json:"conclusion"`
	Receiver    string `json:"receiver"`
	ReceiveDate string `json:"receive_date"`
	Description string `json:"description"`
	CreatedAt   string `json:"created_at"`
}

type ProcessingRecord struct {
	ID           int64  `json:"id"`
	FormID       int64  `json:"form_id"`
	Action       string `json:"action"`
	FromStatus   string `json:"from_status"`
	ToStatus     string `json:"to_status"`
	OperatorID   int64  `json:"operator_id"`
	OperatorName string `json:"operator_name"`
	OperatorRole string `json:"operator_role"`
	Opinion      string `json:"opinion"`
	CreatedAt    string `json:"created_at"`
}

type AuditLog struct {
	ID            int64  `json:"id"`
	FormID        int64  `json:"form_id"`
	Action        string `json:"action"`
	BeforeStatus  string `json:"before_status"`
	AfterStatus   string `json:"after_status"`
	OperatorID    int64  `json:"operator_id"`
	OperatorName  string `json:"operator_name"`
	OperatorRole  string `json:"operator_role"`
	Detail        string `json:"detail"`
	FailureReason string `json:"failure_reason"`
	CreatedAt     string `json:"created_at"`
}

type FormDetail struct {
	WitnessSamplingForm
	MaterialWitnesses    []MaterialWitness     `json:"material_witnesses"`
	TestingRegistrations []TestingRegistration `json:"testing_registrations"`
	ReportRecoveries     []ReportRecovery      `json:"report_recoveries"`
	ProcessingRecords    []ProcessingRecord    `json:"processing_records"`
}

type FormListResponse struct {
	List  []WitnessSamplingForm `json:"list"`
	Total int                   `json:"total"`
	Stats FormStats             `json:"stats"`
}

type FormStats struct {
	Draft    int `json:"draft"`
	Pending  int `json:"pending"`
	Archived int `json:"archived"`
}

type FormStatsResponse struct {
	Draft        int `json:"draft"`
	Pending      int `json:"pending"`
	Archived     int `json:"archived"`
	OverdueCount int `json:"overdue_count"`
}

type LoginRequest struct {
	Username string `json:"username"`
}

type CreateFormRequest struct {
	ProjectName          string                     `json:"project_name"`
	SamplingLocation     string                     `json:"sampling_location"`
	SamplingDate         string                     `json:"sampling_date"`
	MaterialName         string                     `json:"material_name"`
	MaterialSpec         string                     `json:"material_spec"`
	SampleQuantity       string                     `json:"sample_quantity"`
	SampleUnit           string                     `json:"sample_unit"`
	Deadline             string                     `json:"deadline"`
	MaterialWitnesses    []MaterialWitnessInput     `json:"material_witnesses"`
	TestingRegistrations []TestingRegistrationInput `json:"testing_registrations"`
	ReportRecoveries     []ReportRecoveryInput      `json:"report_recoveries"`
}

type MaterialWitnessInput struct {
	WitnessMethod string `json:"witness_method"`
	WitnessResult string `json:"witness_result"`
	WitnessPerson string `json:"witness_person"`
	WitnessDate   string `json:"witness_date"`
	Description   string `json:"description"`
}

type TestingRegistrationInput struct {
	TestItem           string `json:"test_item"`
	TestStandard       string `json:"test_standard"`
	TestInstitution    string `json:"test_institution"`
	SentDate           string `json:"sent_date"`
	ExpectedReturnDate string `json:"expected_return_date"`
	SampleCondition    string `json:"sample_condition"`
	Description        string `json:"description"`
}

type ReportRecoveryInput struct {
	ReportNo    string `json:"report_no"`
	ReportDate  string `json:"report_date"`
	TestResult  string `json:"test_result"`
	Conclusion  string `json:"conclusion"`
	Receiver    string `json:"receiver"`
	ReceiveDate string `json:"receive_date"`
	Description string `json:"description"`
}

type StatusActionRequest struct {
	Opinion      string `json:"opinion"`
	ReturnReason string `json:"return_reason"`
	Version      int    `json:"version"`
}

type BatchFormItem struct {
	FormID  int64 `json:"form_id"`
	Version int   `json:"version"`
}

type BatchRequest struct {
	Action       string          `json:"action"`
	Forms        []BatchFormItem `json:"forms"`
	FormIDs      []int64         `json:"form_ids"`
	Opinion      string          `json:"opinion"`
	ReturnReason string          `json:"return_reason"`
}

type BatchResultItem struct {
	FormID  int64  `json:"form_id"`
	FormNo  string `json:"form_no,omitempty"`
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type BatchProcessResponse struct {
	Results      []BatchResultItem `json:"results"`
	Total        int               `json:"total"`
	SuccessCount int               `json:"success_count"`
	FailCount    int               `json:"fail_count"`
}

type ErrorResponse struct {
	Error string `json:"error"`
	Code  string `json:"code"`
}

type UpdateFormRequest struct {
	CreateFormRequest
	Version int `json:"version"`
}

func CalculateOverdueLevel(deadline string) string {
	t, err := time.Parse("2006-01-02", deadline)
	if err != nil {
		return "normal"
	}
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	deadlineDate := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, t.Location())
	days := deadlineDate.Sub(today).Hours() / 24
	if days < 0 {
		return "overdue"
	}
	if days <= 3 {
		return "approaching"
	}
	return "normal"
}

func StatusDisplayName(status string) string {
	switch status {
	case "draft":
		return "草稿"
	case "pending_supervisor":
		return "待审核主管审核"
	case "pending_reviewer":
		return "待复核负责人复核"
	case "returned":
		return "已退回"
	case "archived":
		return "已归档"
	default:
		return status
	}
}

func OverdueLevelDisplayName(level string) string {
	switch level {
	case "normal":
		return "正常"
	case "approaching":
		return "即将逾期"
	case "overdue":
		return "已逾期"
	default:
		return level
	}
}

func CurrentHandlerRoleDisplayName(role string) string {
	switch role {
	case "registrar":
		return "登记员"
	case "supervisor":
		return "审核主管"
	case "reviewer":
		return "复核负责人"
	case "":
		return "无"
	default:
		return role
	}
}

func GetOverdueResponsible(form WitnessSamplingForm) string {
	if form.OverdueLevel == "normal" || form.OverdueLevel == "" {
		return ""
	}
	if form.Status == "archived" {
		return ""
	}
	handlerName := CurrentHandlerRoleDisplayName(form.CurrentHandlerRole)
	if handlerName == "无" {
		handlerName = "创建人"
	}
	return handlerName
}

func IsBlank(s string) bool {
	return strings.TrimSpace(s) == ""
}
