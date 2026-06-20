package database

import (
	"time"
)

type User struct {
	ID        string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	Username  string    `gorm:"unique;type:varchar(50)" json:"username"`
	Password  string    `gorm:"type:varchar(255)" json:"-"`
	Name      string    `gorm:"type:varchar(50)" json:"name"`
	Role      string    `gorm:"type:varchar(20)" json:"role"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type FollowUpRecord struct {
	ID               string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	PatientName        string    `gorm:"type:varchar(50)" json:"patient_name"`
	PatientIDCard      string    `gorm:"type:varchar(18)" json:"patient_id_card"`
	PatientPhone     string    `gorm:"type:varchar(20)" json:"patient_phone"`
	VisitDate         time.Time `json:"visit_date"`
	Department       string    `gorm:"type:varchar(50)" json:"department"`
	DoctorName       string    `gorm:"type:varchar(50)" json:"doctor_name"`
	Diagnosis        string    `gorm:"type:text" json:"diagnosis"`
	Prescription     string    `gorm:"type:text" json:"prescription"`
	Status           string    `gorm:"type:varchar(20)" json:"status"`
	CurrentHandler   string    `gorm:"type:varchar(36)" json:"current_handler"`
	CurrentHandlerName string   `gorm:"type:varchar(50)" json:"current_handler_name"`
	Version          int       `gorm:"default:1" json:"version"`
	CreatedBy        string    `gorm:"type:varchar(36)" json:"created_by"`
	CreatedByName    string    `gorm:"type:varchar(50)" json:"created_by_name"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
	ExpectedFollowUpDate time.Time `json:"expected_follow_up_date"`
	ActualFollowUpDate *time.Time `json:"actual_follow_up_date"`
	FollowUpContent  string    `gorm:"type:text" json:"follow_up_content"`
	FollowUpResult   string    `gorm:"type:text" json:"follow_up_result"`
	EvidenceMissing bool      `gorm:"default:false" json:"evidence_missing"`
	EvidenceReason  string    `gorm:"type:text" json:"evidence_reason"`
	IsOverdue       bool      `gorm:"default:false" json:"is_overdue"`
	OverdueReason   string    `gorm:"type:text" json:"overdue_reason"`
	RejectReason    string    `gorm:"type:text" json:"reject_reason"`
	AppointmentID      string    `gorm:"type:varchar(36)" json:"appointment_id"`
	TriageID         string    `gorm:"type:varchar(36)" json:"triage_id"`
	AppealID         string    `gorm:"type:varchar(36)" json:"appeal_id"`
}

type Appointment struct {
	ID              string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	FollowUpID       string    `gorm:"type:varchar(36)" json:"follow_up_id"`
	PatientName     string    `gorm:"type:varchar(50)" json:"patient_name"`
	PatientPhone    string    `gorm:"type:varchar(20)" json:"patient_phone"`
	AppointmentDate time.Time `json:"appointment_date"`
	Department      string    `gorm:"type:varchar(50)" json:"department"`
	Status          string    `gorm:"type:varchar(20)" json:"status"`
	Remark          string    `gorm:"type:text" json:"remark"`
	CreatedAt       time.Time `json:"created_at"`
}

type Triage struct {
	ID          string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	FollowUpID   string    `gorm:"type:varchar(36)" json:"follow_up_id"`
	PatientName string    `gorm:"type:varchar(50)" json:"patient_name"`
	TriageTime  time.Time `json:"triage_time"`
	DoctorName  string    `gorm:"type:varchar(50)" json:"doctor_name"`
	Department  string    `gorm:"type:varchar(50)" json:"department"`
	VitalSigns  string    `gorm:"type:text" json:"vital_signs"`
	Symptoms    string    `gorm:"type:text" json:"symptoms"`
	Remark      string    `gorm:"type:text" json:"remark"`
	CreatedAt   time.Time `json:"created_at"`
}

type FollowUpEvidence struct {
	ID             string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	FollowUpID     string    `gorm:"type:varchar(36)" json:"follow_up_id"`
	EvidenceType   string    `gorm:"type:varchar(50)" json:"evidence_type"`
	EvidenceURL    string    `gorm:"type:text" json:"evidence_url"`
	Description  string    `gorm:"type:text" json:"description"`
	UploadedBy    string    `gorm:"type:varchar(36)" json:"uploaded_by"`
	UploadedByName string  `gorm:"type:varchar(50)" json:"uploaded_by_name"`
	CreatedAt    time.Time `json:"created_at"`
}

type Appeal struct {
	ID                string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	FollowUpID       string    `gorm:"type:varchar(36)" json:"follow_up_id"`
	PatientName       string    `gorm:"type:varchar(50)" json:"patient_name"`
	AppealReason      string    `gorm:"type:text" json:"appeal_reason"`
	Status              string    `gorm:"type:varchar(20)" json:"status"`
	Submitter         string    `gorm:"type:varchar(36)" json:"submitter"`
	SubmitterName     string    `gorm:"type:varchar(50)" json:"submitter_name"`
	Handler           string    `gorm:"type:varchar(36)" json:"handler"`
	HandlerName       string    `gorm:"type:varchar(50)" json:"handler_name"`
	RejectReason      string    `gorm:"type:text" json:"reject_reason"`
	SupplementContent string    `gorm:"type:text" json:"supplement_content"`
	ResubmitCount     int       `gorm:"default:0" json:"resubmit_count"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type AuditLog struct {
	ID           string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	FollowUpID  string    `gorm:"type:varchar(36)" json:"follow_up_id"`
	Action       string    `gorm:"type:varchar(50)" json:"action"`
	OldStatus    string    `gorm:"type:varchar(20)" json:"old_status"`
	NewStatus    string    `gorm:"type:varchar(20)" json:"new_status"`
	Operator     string    `gorm:"type:varchar(36)" json:"operator"`
	OperatorName string    `gorm:"type:varchar(50)" json:"operator_name"`
	Remark       string    `gorm:"type:text" json:"remark"`
	CreatedAt    time.Time `json:"created_at"`
}

const (
	StatusPending         = "pending"
	StatusAccepted      = "accepted"
	StatusReviewing     = "reviewing"
	StatusProcessing = "processing"
	StatusCompleted    = "completed"
	StatusRejected     = "rejected"
	StatusReturned      = "returned"
	StatusOverdue       = "overdue"
	StatusEvidenceMissing = "evidence_missing"
)

const (
	RoleGuide   = "guide_nurse"
	RoleDoctor  = "general_doctor"
	RoleDirector = "medical_director"
)

const (
	AppealStatusSubmitted   = "submitted"
	AppealStatusAccepted  = "accepted"
	AppealStatusRejected  = "rejected"
	AppealStatusResubmitted = "resubmitted"
	AppealStatusApproved   = "approved"
)
