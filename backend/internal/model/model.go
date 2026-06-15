package model

import "time"

type User struct {
	ID           string `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
	Role         string `json:"role"`
	Name         string `json:"name"`
}

type PestForm struct {
	ID             string            `json:"id"`
	Title          string            `json:"title"`
	Location       string            `json:"location"`
	PestType       string            `json:"pest_type"`
	Description    string            `json:"description"`
	Severity       string            `json:"severity"`
	Status         string            `json:"status"`
	CurrentSection string            `json:"current_section"`
	IsOverdue      bool              `json:"is_overdue"`
	OverdueDays    int               `json:"overdue_days"`
	HasException   bool              `json:"has_exception"`
	ExceptionType  *string           `json:"exception_type"`
	CreatedBy      string            `json:"created_by"`
	CreatedAt      string            `json:"created_at"`
	UpdatedAt      string            `json:"updated_at"`
	Deadline       string            `json:"deadline"`
	Report         *ReportSection    `json:"report"`
	Treatment      *TreatmentSection `json:"treatment"`
	Recheck        *RecheckSection   `json:"recheck"`
}

type ReportSection struct {
	ID           string       `json:"id"`
	FormID       string       `json:"form_id"`
	ReporterName string       `json:"reporter_name"`
	ReportTime   string       `json:"report_time"`
	FieldNotes   string       `json:"field_notes"`
	Attachments  []Attachment `json:"attachments"`
}

type TreatmentSection struct {
	ID              string       `json:"id"`
	FormID          string       `json:"form_id"`
	AdvisorName     string       `json:"advisor_name"`
	AdviceTime      string       `json:"advice_time"`
	TreatmentAdvice string       `json:"treatment_advice"`
	Attachments     []Attachment `json:"attachments"`
}

type RecheckSection struct {
	ID            string       `json:"id"`
	FormID        string       `json:"form_id"`
	RecheckerName string       `json:"rechecker_name"`
	RecheckTime   string       `json:"recheck_time"`
	RecheckResult string       `json:"recheck_result"`
	IsPassed      bool         `json:"is_passed"`
	Attachments   []Attachment `json:"attachments"`
}

type Attachment struct {
	ID         string `json:"id"`
	FormID     string `json:"form_id"`
	Section    string `json:"section"`
	Filename   string `json:"filename"`
	Filepath   string `json:"filepath"`
	UploadedAt string `json:"uploaded_at"`
}

type TimelineEvent struct {
	ID           string `json:"id"`
	FormID       string `json:"form_id"`
	Action       string `json:"action"`
	FromStatus   string `json:"from_status"`
	ToStatus     string `json:"to_status"`
	Operator     string `json:"operator"`
	OperatorRole string `json:"operator_role"`
	Comment      string `json:"comment"`
	CreatedAt    string `json:"created_at"`
}

type AuditNote struct {
	ID         string `json:"id"`
	FormID     string `json:"form_id"`
	Content    string `json:"content"`
	Author     string `json:"author"`
	AuthorRole string `json:"author_role"`
	CreatedAt  string `json:"created_at"`
}

type SupplementRecord struct {
	ID        string `json:"id"`
	FormID    string `json:"form_id"`
	Section   string `json:"section"`
	Content   string `json:"content"`
	Reason    string `json:"reason"`
	Operator  string `json:"operator"`
	CreatedAt string `json:"created_at"`
}

type ExceptionRecord struct {
	ID            string `json:"id"`
	FormID        string `json:"form_id"`
	ExceptionType string `json:"exception_type"`
	Reason        string `json:"reason"`
	Operator      string `json:"operator"`
	CreatedAt     string `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type AdvanceRequest struct {
	Action          string `json:"action"`
	AdvisorName     string `json:"advisor_name,omitempty"`
	TreatmentAdvice string `json:"treatment_advice,omitempty"`
	RecheckerName   string `json:"rechecker_name,omitempty"`
	RecheckResult   string `json:"recheck_result,omitempty"`
	IsPassed        *bool  `json:"is_passed,omitempty"`
	Comment         string `json:"comment,omitempty"`
}

type SupplementRequest struct {
	Section string `json:"section"`
	Content string `json:"content"`
	Reason  string `json:"reason"`
}

type ExceptionRequest struct {
	ExceptionType string `json:"exception_type"`
	Reason        string `json:"reason"`
}

type BatchItem struct {
	Section         string `json:"section"`
	AdvisorName     string `json:"advisor_name,omitempty"`
	TreatmentAdvice string `json:"treatment_advice,omitempty"`
	RecheckerName   string `json:"rechecker_name,omitempty"`
	RecheckResult   string `json:"recheck_result,omitempty"`
	IsPassed        *bool  `json:"is_passed,omitempty"`
	Comment         string `json:"comment,omitempty"`
}

type BatchRequest struct {
	FormIDs []string    `json:"form_ids"`
	Action  string      `json:"action"`
	Items   []BatchItem `json:"items,omitempty"`
}

type BatchResult struct {
	FormID  string `json:"form_id"`
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type CreateFormRequest struct {
	Title        string `json:"title"`
	Location     string `json:"location"`
	PestType     string `json:"pest_type"`
	Description  string `json:"description"`
	Severity     string `json:"severity"`
	Deadline     string `json:"deadline"`
	ReporterName string `json:"reporter_name"`
	FieldNotes   string `json:"field_notes"`
}

type AuditNoteRequest struct {
	Content string `json:"content"`
}

func NowISO() string {
	return time.Now().Format("2006-01-02T15:04:05Z07:00")
}
