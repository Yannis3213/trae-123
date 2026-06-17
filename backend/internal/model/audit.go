package model

import "time"

type AuditLog struct {
	ID           int64     `json:"id"`
	FormID       int64     `json:"formId"`
	OperatorID   int64     `json:"operatorId"`
	OperatorName string    `json:"operatorName"`
	Action       string    `json:"action"`
	OldStatus    string    `json:"oldStatus"`
	NewStatus    string    `json:"newStatus"`
	Remark       string    `json:"remark"`
	CreatedAt    time.Time `json:"createdAt"`
}

type FormVersion struct {
	ID           int64     `json:"id"`
	FormID       int64     `json:"formId"`
	Version      int       `json:"version"`
	SnapshotJSON string    `json:"snapshotJson"`
	CreatedAt    time.Time `json:"createdAt"`
	CreatedBy    string    `json:"createdBy"`
}
