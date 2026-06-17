package dto

type Response struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string   `json:"token"`
	User  UserInfo `json:"user"`
}

type UserInfo struct {
	Username string `json:"username"`
	Name     string `json:"name"`
	Role     string `json:"role"`
}

type ReviewQuery struct {
	Status       string `form:"status"`
	Priority     string `form:"priority"`
	Handler      string `form:"handler"`
	ExceptionTag string `form:"exceptionTag"`
	Page         int    `form:"page,default=1"`
	PageSize     int    `form:"pageSize,default=10"`
}

type ReviewListResponse struct {
	List  []ReviewItem `json:"list"`
	Total int64        `json:"total"`
}

type ReviewItem struct {
	ID                int      `json:"id"`
	OrderNo           string   `json:"orderNo"`
	CustomerName      string   `json:"customerName"`
	Priority          string   `json:"priority"`
	Status            string   `json:"status"`
	Creator           string   `json:"creator"`
	CurrentHandler    string   `json:"currentHandler"`
	Deadline          string   `json:"deadline"`
	ResponsiblePerson string   `json:"responsiblePerson"`
	ExceptionTags     []string `json:"exceptionTags"`
	CreatedAt         string   `json:"createdAt"`
	Version           int      `json:"version"`
	BatchID           int      `json:"batchId,omitempty"`
	BatchNo           string   `json:"batchNo,omitempty"`
	ProcessingResult  string   `json:"processingResult,omitempty"`
}

type CreateReviewRequest struct {
	CustomerName      string `json:"customerName" binding:"required"`
	IDCard            string `json:"idCard" binding:"required"`
	Priority          string `json:"priority" binding:"required,oneof=high medium low"`
	Deadline          string `json:"deadline" binding:"required"`
	ResponsiblePerson string `json:"responsiblePerson"`
	AuditRemark       string `json:"auditRemark"`
}

type UpdateStatusRequest struct {
	TargetStatus     string `json:"targetStatus" binding:"required,oneof=pending processing closed rejected"`
	Version          int    `json:"version" binding:"required"`
	Remark           string `json:"remark"`
	RejectReason     string `json:"rejectReason"`
	ProcessingResult string `json:"processingResult"`
}

type SaveMaterialsRequest struct {
	IDCardFront        bool `json:"idCardFront"`
	IDCardBack         bool `json:"idCardBack"`
	BankCard           bool `json:"bankCard"`
	RiskAssessment     bool `json:"riskAssessment"`
	AccountApplication bool `json:"accountApplication"`
}

type SaveImagesRequest struct {
	SignaturePhoto    bool `json:"signaturePhoto"`
	ScenePhoto        bool `json:"scenePhoto"`
	IDCardHoldPhoto   bool `json:"idCardHoldPhoto"`
	BankCardHoldPhoto bool `json:"bankCardHoldPhoto"`
}

type SaveArchiveRequest struct {
	ReviewOpinion   string `json:"reviewOpinion"`
	ArchiveStatus   string `json:"archiveStatus" binding:"required,oneof=pending completed"`
	ArchiveNumber   string `json:"archiveNumber"`
	ArchiveLocation string `json:"archiveLocation"`
}

type Attachment struct {
	ID         int    `json:"id"`
	Name       string `json:"name"`
	Type       string `json:"type"`
	Size       int64  `json:"size"`
	UploadedBy string `json:"uploadedBy"`
	UploadedAt string `json:"uploadedAt"`
	URL        string `json:"url"`
	Category   string `json:"category"`
}

type ReviewDetailResponse struct {
	BasicInfo       ReviewBasicInfo    `json:"basicInfo"`
	AccountMaterials *AccountMaterialsInfo `json:"accountMaterials"`
	ImageMaterials   *ImageMaterialsInfo   `json:"imageMaterials"`
	Archive          *ArchiveInfo          `json:"archive"`
	Attachments      []Attachment          `json:"attachments"`
	AuditLogs        []AuditLogInfo        `json:"auditLogs"`
}

type ReviewBasicInfo struct {
	ID                int      `json:"id"`
	OrderNo           string   `json:"orderNo"`
	CustomerName      string   `json:"customerName"`
	IDCard            string   `json:"idCard"`
	Priority          string   `json:"priority"`
	Status            string   `json:"status"`
	Creator           string   `json:"creator"`
	CurrentHandler    string   `json:"currentHandler"`
	Deadline          string   `json:"deadline"`
	ResponsiblePerson string   `json:"responsiblePerson"`
	ExceptionTags     []string `json:"exceptionTags"`
	Version           int      `json:"version"`
	AuditRemark       string   `json:"auditRemark"`
	RejectReason      string   `json:"rejectReason"`
	CreatedAt         string   `json:"createdAt"`
	UpdatedAt         string   `json:"updatedAt"`
	IsTimeout         bool     `json:"isTimeout"`
	BatchID           int      `json:"batchId,omitempty"`
	BatchNo           string   `json:"batchNo,omitempty"`
	ProcessingResult  string   `json:"processingResult,omitempty"`
	ProcessingTime    string   `json:"processingTime,omitempty"`
	Processor         string   `json:"processor,omitempty"`
}

type AccountMaterialsInfo struct {
	IDCardFront        bool     `json:"idCardFront"`
	IDCardBack         bool     `json:"idCardBack"`
	BankCard           bool     `json:"bankCard"`
	RiskAssessment     bool     `json:"riskAssessment"`
	AccountApplication bool     `json:"accountApplication"`
	MissingItems       []string `json:"missingItems"`
}

type ImageMaterialsInfo struct {
	SignaturePhoto    bool     `json:"signaturePhoto"`
	ScenePhoto        bool     `json:"scenePhoto"`
	IDCardHoldPhoto   bool     `json:"idCardHoldPhoto"`
	BankCardHoldPhoto bool     `json:"bankCardHoldPhoto"`
	MissingItems      []string `json:"missingItems"`
}

type ArchiveInfo struct {
	ReviewOpinion   string `json:"reviewOpinion"`
	ArchiveStatus   string `json:"archiveStatus"`
	ArchiveNumber   string `json:"archiveNumber"`
	ArchiveLocation string `json:"archiveLocation"`
	Reviewer        string `json:"reviewer"`
	ReviewTime      string `json:"reviewTime"`
}

type AuditLogInfo struct {
	ID           int    `json:"id"`
	Operator     string `json:"operator"`
	OperatorRole string `json:"operatorRole"`
	Operation    string `json:"operation"`
	OldStatus    string `json:"oldStatus"`
	NewStatus    string `json:"newStatus"`
	Remark       string `json:"remark"`
	CreatedAt    string `json:"createdAt"`
	IPAddress    string `json:"ipAddress,omitempty"`
}

type BatchImportResponse struct {
	BatchID      int          `json:"batchId"`
	BatchNo      string       `json:"batchNo"`
	TotalCount   int          `json:"totalCount"`
	SuccessCount int          `json:"successCount"`
	FailCount    int          `json:"failCount"`
	ImportTime   string       `json:"importTime"`
	ImportedBy   string       `json:"importedBy"`
	Details      []FailDetail `json:"details,omitempty"`
}

type FailDetail struct {
	Row       int    `json:"row"`
	Content   string `json:"content"`
	Reason    string `json:"reason"`
	ErrorCode int    `json:"errorCode,omitempty"`
}

type AuditStatsResponse struct {
	TotalCount        int            `json:"totalCount"`
	PendingCount      int            `json:"pendingCount"`
	ProcessingCount   int            `json:"processingCount"`
	ClosedCount       int            `json:"closedCount"`
	TimeoutCount      int            `json:"timeoutCount"`
	MissingCount      int            `json:"missingCount"`
	ExceptionStats    map[string]int `json:"exceptionStats"`
	TodayCount        int            `json:"todayCount"`
	AvgProcessingTime float64        `json:"avgProcessingTime"`
}

type AuditLogQuery struct {
	Operator  string `form:"operator"`
	StartTime string `form:"startTime"`
	EndTime   string `form:"endTime"`
	Page      int    `form:"page,default=1"`
	PageSize  int    `form:"pageSize,default=20"`
}

type AuditLogListResponse struct {
	List  []AuditLogDetail `json:"list"`
	Total int64            `json:"total"`
}

type AuditLogDetail struct {
	ID           int    `json:"id"`
	ReviewID     int    `json:"reviewId"`
	OrderNo      string `json:"orderNo"`
	CustomerName string `json:"customerName"`
	Operator     string `json:"operator"`
	OperatorRole string `json:"operatorRole"`
	Operation    string `json:"operation"`
	OldStatus    string `json:"oldStatus"`
	NewStatus    string `json:"newStatus"`
	Remark       string `json:"remark"`
	CreatedAt    string `json:"createdAt"`
	IPAddress    string `json:"ipAddress,omitempty"`
}
