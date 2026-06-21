package models

import "time"

type User struct {
	ID        int64     `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"`
	Role      string    `json:"role"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type Student struct {
	ID         int64     `json:"id"`
	Name       string    `json:"name"`
	StudentNo  string    `json:"student_no"`
	Grade      string    `json:"grade"`
	Phone      string    `json:"phone"`
	ParentName string    `json:"parent_name"`
	CreatedAt  time.Time `json:"created_at"`
}

type CourseSchedule struct {
	ID          int64     `json:"id"`
	CourseName  string    `json:"course_name"`
	StudentID   int64     `json:"student_id"`
	StudentName string    `json:"student_name,omitempty"`
	Teacher     string    `json:"teacher"`
	ClassTime   string    `json:"class_time"`
	Classroom   string    `json:"classroom"`
	Status      string    `json:"status"`
	CreatedAt   time.Time `json:"created_at"`
}

type AfterClassFeedback struct {
	ID           int64     `json:"id"`
	ScheduleID   int64     `json:"schedule_id"`
	StudentID    int64     `json:"student_id"`
	StudentName  string    `json:"student_name,omitempty"`
	CourseName   string    `json:"course_name,omitempty"`
	Content      string    `json:"content"`
	VerifyStatus string    `json:"verify_status"`
	VerifiedBy   int64     `json:"verified_by,omitempty"`
	VerifiedAt   time.Time `json:"verified_at,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}

type ServiceOrder struct {
	ID                 int64     `json:"id"`
	OrderNo            string    `json:"order_no"`
	StudentID          int64     `json:"student_id"`
	StudentName        string    `json:"student_name,omitempty"`
	StudentNo          string    `json:"student_no,omitempty"`
	Type               string    `json:"type"`
	Description        string    `json:"description"`
	Status             string    `json:"status"`
	CurrentStage       string    `json:"current_stage"`
	CreatedBy          int64     `json:"created_by"`
	CreatorName        string    `json:"creator_name,omitempty"`
	CreatorRole        string    `json:"creator_role,omitempty"`
	AssignedTo         int64     `json:"assigned_to,omitempty"`
	AssigneeName       string    `json:"assignee_name,omitempty"`
	PrincipalReviewed  bool      `json:"principal_reviewed"`
	Evidence           string    `json:"evidence"`
	ExceptionReason    string    `json:"exception_reason"`
	IsOverdue          bool      `json:"is_overdue"`
	IsMissingMaterials bool      `json:"is_missing_materials"`
	IsReturned         bool      `json:"is_returned"`
	ReturnReason       string    `json:"return_reason"`
	Version            int       `json:"version"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type ServiceOrderHistory struct {
	ID              int64     `json:"id"`
	OrderID         int64     `json:"order_id"`
	Action          string    `json:"action"`
	OperatorID      int64     `json:"operator_id"`
	OperatorName    string    `json:"operator_name,omitempty"`
	OperatorRole    string    `json:"operator_role"`
	StatusBefore    string    `json:"status_before"`
	StatusAfter     string    `json:"status_after"`
	StageBefore     string    `json:"stage_before"`
	StageAfter      string    `json:"stage_after"`
	Evidence        string    `json:"evidence"`
	Remark          string    `json:"remark"`
	ExceptionReason string    `json:"exception_reason"`
	CreatedAt       time.Time `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}

type CreateOrderRequest struct {
	StudentID   int64  `json:"student_id"`
	Type        string `json:"type"`
	Description string `json:"description"`
	Evidence    string `json:"evidence"`
}

type UpdateOrderStatusRequest struct {
	Status          string `json:"status"`
	Evidence        string `json:"evidence"`
	Remark          string `json:"remark"`
	ExceptionReason string `json:"exception_reason"`
	ReturnReason    string `json:"return_reason"`
	Version         int    `json:"version"`
}

type BatchOperationRequest struct {
	OrderIDs        []int64                   `json:"order_ids"`
	Orders          []BatchOperationOrderItem `json:"orders"`
	Action          string                    `json:"action"`
	Evidence        string                    `json:"evidence"`
	Remark          string                    `json:"remark"`
	ExceptionReason string                    `json:"exception_reason"`
	ReturnReason    string                    `json:"return_reason"`
	Status          string                    `json:"status"`
}

type BatchOperationOrderItem struct {
	ID      int64 `json:"id"`
	Version int   `json:"version"`
}

type DuplicateCheckResult struct {
	IsDuplicate    bool   `json:"is_duplicate"`
	Reason         string `json:"reason"`
	ExistingOrder  *ServiceOrder `json:"existing_order,omitempty"`
}
