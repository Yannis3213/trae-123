package models

import "time"

type AuditTrail struct {
	ID           string    `json:"id"`
	FormID       string    `json:"form_id"`
	Action       string    `json:"action"`
	FromStatus   string    `json:"from_status"`
	ToStatus     string    `json:"to_status"`
	Operator     string    `json:"operator"`
	OperatorRole string    `json:"operator_role"`
	Remarks      string    `json:"remarks"`
	CreatedAt    time.Time `json:"created_at"`
}
