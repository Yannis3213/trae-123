package models

import "time"

type Role string

const (
	RolePlanner    Role = "planner"
	RoleGuideChief Role = "guide_chief"
	RoleOperator Role = "operator"
)

type OrderStatus string

const (
	StatusPending OrderStatus = "待派发"
	StatusProcessing OrderStatus = "处理中"
	StatusClosed   OrderStatus = "已关闭"
)

type Stage string

const (
	StageQuotation  Stage = "线路报价"
	StageEnrollment Stage = "报名确认"
	StageDeparture  Stage = "出团审核"
)

type VerificationStatus string

const (
	VerificationPending  VerificationStatus = "待核验"
	VerificationPassed   VerificationStatus = "已通过"
	VerificationFailed   VerificationStatus = "未通过"
)

type RecordType string

const (
	RecordOriginal RecordType = "original"
	RecordSupplementary RecordType = "supplementary"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Role     Role   `json:"role"`
	RealName string `json:"real_name"`
}

type RouteQuotation struct {
	ID             string    `json:"id"`
	OrderID        string    `json:"order_id"`
	RouteName      string    `json:"route_name"`
	DepartureDate  string    `json:"departure_date"`
	ReturnDate     string    `json:"return_date"`
	AdultPrice     float64   `json:"adult_price"`
	ChildPrice     float64   `json:"child_price"`
	AdultCount     int       `json:"adult_count"`
	ChildCount     int       `json:"child_count"`
	TotalAmount    float64   `json:"total_amount"`
	QuotationDesc  string    `json:"quotation_desc"`
	EvidenceURLs     []string  `json:"evidence_urls"`
	Remark         string    `json:"remark"`
	CreatedAt      time.Time `json:"created_at"`
	CreatedBy      string    `json:"created_by"`
	VerificationStatus VerificationStatus `json:"verification_status"`
	VerificationRemark string `json:"verification_remark"`
}

type EnrollmentConfirm struct {
	ID             string    `json:"id"`
	OrderID        string    `json:"order_id"`
	CustomerName   string    `json:"customer_name"`
	CustomerPhone  string    `json:"customer_phone"`
	IDCardList     []string  `json:"id_card_list"`
	PaymentStatus  string    `json:"payment_status"`
	PaymentAmount  float64   `json:"payment_amount"`
	SignEvidenceURLs []string `json:"sign_evidence_urls"`
	Remark         string    `json:"remark"`
	CreatedAt      time.Time `json:"created_at"`
	CreatedBy      string    `json:"created_by"`
	VerificationStatus VerificationStatus `json:"verification_status"`
	VerificationRemark string `json:"verification_remark"`
}

type DepartureReview struct {
	ID             string    `json:"id"`
	OrderID        string    `json:"order_id"`
	GuideName      string    `json:"guide_name"`
	GuidePhone     string    `json:"guide_phone"`
	VehiclePlate   string    `json:"vehicle_plate"`
	DriverName     string    `json:"driver_name"`
	DepartureTime  string    `json:"departure_time"`
	ChecklistItems map[string]bool `json:"checklist_items"`
	EvidenceURLs   []string  `json:"evidence_urls"`
	Remark         string    `json:"remark"`
	CreatedAt      time.Time `json:"created_at"`
	CreatedBy      string    `json:"created_by"`
	VerificationStatus VerificationStatus `json:"verification_status"`
	VerificationRemark string `json:"verification_remark"`
}

type OrderRecord struct {
	ID         string     `json:"id"`
	OrderID    string     `json:"order_id"`
	RecordType RecordType `json:"record_type"`
	Stage      Stage      `json:"stage"`
	Content    string     `json:"content"`
	Source     string     `json:"source"`
	SubmittedBy string     `json:"submitted_by"`
	SubmittedAt time.Time  `json:"submitted_at"`
	EvidenceURLs []string `json:"evidence_urls"`
	FailReason string     `json:"fail_reason,omitempty"`
}

type TravelOrder struct {
	ID                   string              `json:"id"`
	OrderNo              string              `json:"order_no"`
	RouteQuotationID    string              `json:"route_quotation_id"`
	Status               OrderStatus          `json:"status"`
	CurrentStage         Stage               `json:"current_stage"`
	RouteQuotation      *RouteQuotation     `json:"route_quotation,omitempty"`
	EnrollmentConfirm   *EnrollmentConfirm  `json:"enrollment_confirm,omitempty"`
	DepartureReview     *DepartureReview    `json:"departure_review,omitempty"`
	ExceptionReason    string              `json:"exception_reason,omitempty"`
	CloseReason        string              `json:"close_reason,omitempty"`
	CreatedAt          time.Time           `json:"created_at"`
	UpdatedAt          time.Time           `json:"updated_at"`
	CreatedBy          string              `json:"created_by"`
	AssignedTo         string              `json:"assigned_to,omitempty"`
	ReviewedBy         string              `json:"reviewed_by,omitempty"`
}

type CreateOrderRequest struct {
	RouteName      string    `json:"route_name"`
	DepartureDate  string    `json:"departure_date"`
	ReturnDate     string    `json:"return_date"`
	AdultPrice     float64   `json:"adult_price"`
	ChildPrice     float64   `json:"child_price"`
	AdultCount     int       `json:"adult_count"`
	ChildCount     int       `json:"child_count"`
	QuotationDesc  string    `json:"quotation_desc"`
	EvidenceURLs     []string  `json:"evidence_urls"`
	Remark         string    `json:"remark"`
	CreatedBy      string    `json:"created_by"`
}

type UpdateQuotationRequest struct {
	ID string `json:"id"`
	RouteName      string    `json:"route_name"`
	DepartureDate  string    `json:"departure_date"`
	ReturnDate     string    `json:"return_date"`
	AdultPrice     float64   `json:"adult_price"`
	ChildPrice     float64   `json:"child_price"`
	AdultCount     int       `json:"adult_count"`
	ChildCount     int       `json:"child_count"`
	TotalAmount    float64   `json:"total_amount"`
	QuotationDesc  string    `json:"quotation_desc"`
	EvidenceURLs     []string  `json:"evidence_urls"`
	Remark         string    `json:"remark"`
	SubmittedBy    string    `json:"submitted_by"`
	FailReason     string    `json:"fail_reason,omitempty"`
}

type SubmitEnrollmentRequest struct {
	OrderID         string   `json:"order_id"`
	CustomerName    string   `json:"customer_name"`
	CustomerPhone   string   `json:"customer_phone"`
	IDCardList      []string `json:"id_card_list"`
	PaymentStatus   string   `json:"payment_status"`
	PaymentAmount   float64  `json:"payment_amount"`
	SignEvidenceURLs []string `json:"sign_evidence_urls"`
	Remark          string   `json:"remark"`
	SubmittedBy     string   `json:"submitted_by"`
}

type UpdateEnrollmentRequest struct {
	ID string `json:"id"`
	OrderID         string   `json:"order_id"`
	CustomerName    string   `json:"customer_name"`
	CustomerPhone   string   `json:"customer_phone"`
	IDCardList      []string `json:"id_card_list"`
	PaymentStatus   string   `json:"payment_status"`
	PaymentAmount   float64  `json:"payment_amount"`
	SignEvidenceURLs []string `json:"sign_evidence_urls"`
	Remark          string   `json:"remark"`
	SubmittedBy     string   `json:"submitted_by"`
	FailReason      string   `json:"fail_reason,omitempty"`
}

type SubmitDepartureRequest struct {
	OrderID          string          `json:"order_id"`
	GuideName        string          `json:"guide_name"`
	GuidePhone       string          `json:"guide_phone"`
	VehiclePlate     string          `json:"vehicle_plate"`
	DriverName       string          `json:"driver_name"`
	DepartureTime    string          `json:"departure_time"`
	ChecklistItems   map[string]bool `json:"checklist_items"`
	EvidenceURLs     []string        `json:"evidence_urls"`
	Remark           string          `json:"remark"`
	SubmittedBy      string          `json:"submitted_by"`
}

type UpdateDepartureRequest struct {
	ID string `json:"id"`
	OrderID          string          `json:"order_id"`
	GuideName        string          `json:"guide_name"`
	GuidePhone       string          `json:"guide_phone"`
	VehiclePlate     string          `json:"vehicle_plate"`
	DriverName       string          `json:"driver_name"`
	DepartureTime    string          `json:"departure_time"`
	ChecklistItems   map[string]bool `json:"checklist_items"`
	EvidenceURLs     []string        `json:"evidence_urls"`
	Remark           string          `json:"remark"`
	SubmittedBy      string          `json:"submitted_by"`
	FailReason       string          `json:"fail_reason,omitempty"`
}

type AssignOrderRequest struct {
	OrderIDs   []string `json:"order_ids"`
	AssignedTo string   `json:"assigned_to"`
	Operator   string   `json:"operator"`
}

type VerifyStageRequest struct {
	OrderID       string             `json:"order_id"`
	Stage         Stage              `json:"stage"`
	Pass          bool               `json:"pass"`
	Remark        string             `json:"remark"`
	ReviewedBy    string             `json:"reviewed_by"`
}

type BatchAdvanceRequest struct {
	OrderIDs []string `json:"order_ids"`
	Operator string   `json:"operator"`
}

type ExceptionRequest struct {
	OrderID         string `json:"order_id"`
	ExceptionReason  string `json:"exception_reason"`
	Operator       string `json:"operator"`
}

type CloseOrderRequest struct {
	OrderID     string `json:"order_id"`
	CloseReason string `json:"close_reason"`
	Operator    string `json:"operator"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	User  User   `json:"user"`
	Token string `json:"token"`
}
