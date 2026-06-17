package model

import "time"

type EnrollmentForm struct {
	ID                int64     `json:"id"`
	FormNo            string    `json:"formNo"`
	StudentName       string    `json:"studentName"`
	StudentPhone      string    `json:"studentPhone"`
	CourseName        string    `json:"courseName"`
	CourseDate        string    `json:"courseDate"`
	Status            string    `json:"status"`
	CurrentHandler    string    `json:"currentHandler"`
	Version           int       `json:"version"`
	CreatedBy         string    `json:"createdBy"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
	ExpireDate        string    `json:"expireDate"`
	IsOverdue         bool      `json:"isOverdue"`
	SignInStatus      string    `json:"signInStatus"`
	CertificateStatus string    `json:"certificateStatus"`
	Remark            string    `json:"remark"`
	Evidence          string    `json:"evidence"`
	AbnormalReason    string    `json:"abnormalReason"`
}

type EnrollmentFormCreate struct {
	StudentName       string `json:"studentName"`
	StudentPhone      string `json:"studentPhone"`
	CourseName        string `json:"courseName"`
	CourseDate        string `json:"courseDate"`
	ExpireDate        string `json:"expireDate"`
	Remark            string `json:"remark"`
	Evidence          string `json:"evidence"`
	SignInStatus      string `json:"signInStatus"`
	CertificateStatus string `json:"certificateStatus"`
}

type EnrollmentFormUpdate struct {
	StudentName       string `json:"studentName"`
	StudentPhone      string `json:"studentPhone"`
	CourseName        string `json:"courseName"`
	CourseDate        string `json:"courseDate"`
	ExpireDate        string `json:"expireDate"`
	Remark            string `json:"remark"`
	Evidence          string `json:"evidence"`
	AbnormalReason    string `json:"abnormalReason"`
	SignInStatus      string `json:"signInStatus"`
	CertificateStatus string `json:"certificateStatus"`
}

type FormListResponse struct {
	List  []EnrollmentForm `json:"list"`
	Total int              `json:"total"`
}

type StatisticsResponse struct {
	DraftCount         int `json:"draftCount"`
	PendingReviewCount int `json:"pendingReviewCount"`
	ArchivedCount      int `json:"archivedCount"`
	OverdueCount       int `json:"overdueCount"`
	ExpiringSoonCount  int `json:"expiringSoonCount"`
}

type BatchArchiveRequest struct {
	IDs []int64 `json:"ids"`
}
