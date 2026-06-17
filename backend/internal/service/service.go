package service

import (
	"account-review-system/internal/dto"
	"account-review-system/internal/model"
	"account-review-system/internal/repository"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ErrorCode int

const (
	CodeSuccess            ErrorCode = 0
	CodeBadRequest         ErrorCode = 40000
	CodeMissingMaterials   ErrorCode = 40001
	CodeMissingImages      ErrorCode = 40002
	CodeMissingArchive     ErrorCode = 40003
	CodeTimeout            ErrorCode = 40004
	CodeRejected           ErrorCode = 40005
	CodeInvalidStatus      ErrorCode = 40006
	CodeNoPermission       ErrorCode = 40007
	CodeResultRequired     ErrorCode = 40008
	CodeStatusConflict     ErrorCode = 40009
	CodeBatchNotFound      ErrorCode = 40010
	CodeCSVFormatError     ErrorCode = 40011
	CodeDataValidation     ErrorCode = 40012
	CodeUnauthorized       ErrorCode = 40100
	CodeTokenExpired       ErrorCode = 40101
	CodeForbidden          ErrorCode = 40300
	CodeNotFound           ErrorCode = 40400
	CodeVersionConflict    ErrorCode = 40900
	CodeServerError        ErrorCode = 50000
	CodeDBError            ErrorCode = 50001
	CodeUploadFailed       ErrorCode = 50002
	CodeThirdPartyError    ErrorCode = 50003
)

type ServiceError struct {
	Code    ErrorCode
	Message string
}

func (e *ServiceError) Error() string {
	return e.Message
}

func NewServiceError(code ErrorCode, message string) *ServiceError {
	return &ServiceError{Code: code, Message: message}
}

type AuthService struct {
	userRepo *repository.UserRepository
}

func NewAuthService(db *gorm.DB) *AuthService {
	return &AuthService{
		userRepo: repository.NewUserRepository(db),
	}
}

func (s *AuthService) Login(username, password string) (*model.User, error) {
	user, err := s.userRepo.GetByUsername(username, password)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, NewServiceError(CodeUnauthorized, "用户名或密码错误")
		}
		return nil, err
	}
	return user, nil
}

type ReviewService struct {
	reviewRepo *repository.ReviewRepository
	userRepo   *repository.UserRepository
}

func NewReviewService(db *gorm.DB) *ReviewService {
	return &ReviewService{
		reviewRepo: repository.NewReviewRepository(db),
		userRepo:   repository.NewUserRepository(db),
	}
}

func (s *ReviewService) List(query *dto.ReviewQuery, username, role string) (*dto.ReviewListResponse, error) {
	handler := query.Handler
	if role == "advisor" {
		handler = ""
	}

	reviews, total, err := s.reviewRepo.List(query.Status, query.Priority, handler, query.ExceptionTag, query.Page, query.PageSize)
	if err != nil {
		return nil, err
	}

	items := make([]dto.ReviewItem, 0, len(reviews))
	for _, r := range reviews {
		var tags []string
		json.Unmarshal([]byte(r.ExceptionTags), &tags)

		items = append(items, dto.ReviewItem{
			ID:                r.ID,
			OrderNo:           r.OrderNo,
			CustomerName:      r.CustomerName,
			Priority:          r.Priority,
			Status:            r.Status,
			Creator:           r.Creator,
			CurrentHandler:    r.CurrentHandler,
			Deadline:          r.Deadline.Format("2006-01-02 15:04:05"),
			ResponsiblePerson: r.ResponsiblePerson,
			ExceptionTags:     tags,
			CreatedAt:         r.CreatedAt.Format("2006-01-02 15:04:05"),
			Version:           r.Version,
			BatchID:           r.BatchID,
			BatchNo:           r.BatchNo,
			ProcessingResult:  r.ProcessingResult,
		})
	}

	return &dto.ReviewListResponse{List: items, Total: total}, nil
}

func (s *ReviewService) GetDetail(id int, username, role string) (*dto.ReviewDetailResponse, error) {
	review, err := s.reviewRepo.GetByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, NewServiceError(CodeNotFound, "开户复核单不存在")
		}
		return nil, err
	}

	var tags []string
	json.Unmarshal([]byte(review.ExceptionTags), &tags)

	isTimeout := time.Now().After(review.Deadline)

	basicInfo := dto.ReviewBasicInfo{
		ID:                review.ID,
		OrderNo:           review.OrderNo,
		CustomerName:      review.CustomerName,
		IDCard:            review.IDCard,
		Priority:          review.Priority,
		Status:            review.Status,
		Creator:           review.Creator,
		CurrentHandler:    review.CurrentHandler,
		Deadline:          review.Deadline.Format("2006-01-02 15:04:05"),
		ResponsiblePerson: review.ResponsiblePerson,
		ExceptionTags:     tags,
		Version:           review.Version,
		AuditRemark:       review.AuditRemark,
		RejectReason:      review.RejectReason,
		CreatedAt:         review.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:         review.UpdatedAt.Format("2006-01-02 15:04:05"),
		IsTimeout:         isTimeout,
		BatchID:           review.BatchID,
		BatchNo:           review.BatchNo,
		ProcessingResult:  review.ProcessingResult,
		Processor:         review.Processor,
	}
	if review.ProcessingTime != nil {
		basicInfo.ProcessingTime = review.ProcessingTime.Format("2006-01-02 15:04:05")
	}

	materials, err := s.reviewRepo.GetMaterials(id)
	materialsMissing := []string{}
	if err != nil || materials == nil {
		materials = &model.AccountMaterials{}
	}
	if !materials.IDCardFront {
		materialsMissing = append(materialsMissing, "身份证正面")
	}
	if !materials.IDCardBack {
		materialsMissing = append(materialsMissing, "身份证反面")
	}
	if !materials.BankCard {
		materialsMissing = append(materialsMissing, "银行卡")
	}
	if !materials.RiskAssessment {
		materialsMissing = append(materialsMissing, "风险测评报告")
	}
	if !materials.AccountApplication {
		materialsMissing = append(materialsMissing, "开户申请书")
	}
	materialsInfo := &dto.AccountMaterialsInfo{
		IDCardFront:        materials.IDCardFront,
		IDCardBack:         materials.IDCardBack,
		BankCard:           materials.BankCard,
		RiskAssessment:     materials.RiskAssessment,
		AccountApplication: materials.AccountApplication,
		MissingItems:       materialsMissing,
	}

	images, err := s.reviewRepo.GetImages(id)
	imagesMissing := []string{}
	if err != nil || images == nil {
		images = &model.ImageMaterials{}
	}
	if !images.SignaturePhoto {
		imagesMissing = append(imagesMissing, "客户签名照")
	}
	if !images.ScenePhoto {
		imagesMissing = append(imagesMissing, "开户场景照")
	}
	if !images.IDCardHoldPhoto {
		imagesMissing = append(imagesMissing, "手持身份证照")
	}
	if !images.BankCardHoldPhoto {
		imagesMissing = append(imagesMissing, "手持银行卡照")
	}
	imagesInfo := &dto.ImageMaterialsInfo{
		SignaturePhoto:    images.SignaturePhoto,
		ScenePhoto:        images.ScenePhoto,
		IDCardHoldPhoto:   images.IDCardHoldPhoto,
		BankCardHoldPhoto: images.BankCardHoldPhoto,
		MissingItems:      imagesMissing,
	}

	archive, err := s.reviewRepo.GetArchive(id)
	if err != nil || archive == nil {
		archive = &model.ReviewArchive{}
	}
	archiveInfo := &dto.ArchiveInfo{
		ReviewOpinion:   archive.ReviewOpinion,
		ArchiveStatus:   archive.ArchiveStatus,
		ArchiveNumber:   archive.ArchiveNumber,
		ArchiveLocation: archive.ArchiveLocation,
		Reviewer:        archive.Reviewer,
	}
	if archive.ReviewTime != nil {
		archiveInfo.ReviewTime = archive.ReviewTime.Format("2006-01-02 15:04:05")
	}

	attachments, _ := s.reviewRepo.GetAttachments(id)
	if attachments == nil {
		attachments = []model.Attachment{}
	}
	attachmentInfos := make([]dto.Attachment, 0, len(attachments))
	for _, a := range attachments {
		attachmentInfos = append(attachmentInfos, dto.Attachment{
			ID:         a.ID,
			Name:       a.Name,
			Type:       a.Type,
			Size:       a.Size,
			UploadedBy: a.UploadedBy,
			UploadedAt: a.UploadedAt.Format("2006-01-02 15:04:05"),
			URL:        a.URL,
			Category:   a.Category,
		})
	}

	logs, _ := s.reviewRepo.GetAuditLogs(id)
	if logs == nil {
		logs = []model.AuditLog{}
	}
	logInfos := make([]dto.AuditLogInfo, 0, len(logs))
	for _, l := range logs {
		logInfos = append(logInfos, dto.AuditLogInfo{
			ID:           l.ID,
			Operator:     l.Operator,
			OperatorRole: l.OperatorRole,
			Operation:    l.Operation,
			OldStatus:    l.OldStatus,
			NewStatus:    l.NewStatus,
			Remark:       l.Remark,
			CreatedAt:    l.CreatedAt.Format("2006-01-02 15:04:05"),
			IPAddress:    l.IPAddress,
		})
	}

	return &dto.ReviewDetailResponse{
		BasicInfo:        basicInfo,
		AccountMaterials: materialsInfo,
		ImageMaterials:   imagesInfo,
		Archive:          archiveInfo,
		Attachments:      attachmentInfos,
		AuditLogs:        logInfos,
	}, nil
}

func (s *ReviewService) Create(req *dto.CreateReviewRequest, username, role string) (int, error) {
	if role != "advisor" && role != "manager" {
		return 0, NewServiceError(CodeForbidden, "只有理财顾问或经理可以创建开户复核单")
	}

	user, err := s.userRepo.GetByUsernameOnly(username)
	if err != nil {
		return 0, err
	}

	deadline, err := time.ParseInLocation("2006-01-02", req.Deadline, time.Local)
	if err != nil {
		deadline, _ = time.ParseInLocation("2006-01-02 15:04:05", req.Deadline, time.Local)
	}

	orderNo := fmt.Sprintf("REV%s%04d", time.Now().Format("200601"), int(time.Now().Unix())%10000)

	responsiblePerson := req.ResponsiblePerson
	if responsiblePerson == "" {
		responsiblePerson = user.Name
	}

	exceptionTags, _ := json.Marshal([]string{})

	review := &model.AccountReview{
		OrderNo:           orderNo,
		CustomerName:      req.CustomerName,
		IDCard:            req.IDCard,
		Priority:          req.Priority,
		Status:            "pending",
		Creator:           username,
		CurrentHandler:    "specialist",
		Deadline:          deadline,
		ResponsiblePerson: responsiblePerson,
		ExceptionTags:     string(exceptionTags),
		AuditRemark:       req.AuditRemark,
		Version:           1,
	}

	if err := s.reviewRepo.Create(review); err != nil {
		return 0, err
	}

	s.reviewRepo.CreateAuditLog(&model.AuditLog{
		ReviewID:  review.ID,
		Operator:  username,
		Operation: "创建单据",
		NewStatus: "pending",
		Remark:    req.AuditRemark,
	})

	return review.ID, nil
}

func (s *ReviewService) checkMaterialsComplete(id int) (bool, string) {
	materials, err := s.reviewRepo.GetMaterials(id)
	if err != nil {
		return false, "开户资料查询失败"
	}

	missing := make([]string, 0)
	if !materials.IDCardFront {
		missing = append(missing, "身份证正面")
	}
	if !materials.IDCardBack {
		missing = append(missing, "身份证反面")
	}
	if !materials.BankCard {
		missing = append(missing, "银行卡")
	}
	if !materials.RiskAssessment {
		missing = append(missing, "风险测评报告")
	}
	if !materials.AccountApplication {
		missing = append(missing, "开户申请书")
	}

	if len(missing) > 0 {
		return false, fmt.Sprintf("缺少开户资料：%s", strings.Join(missing, "、"))
	}
	return true, ""
}

func (s *ReviewService) checkImagesComplete(id int) (bool, string) {
	images, err := s.reviewRepo.GetImages(id)
	if err != nil {
		return false, "影像资料查询失败"
	}

	missing := make([]string, 0)
	if !images.SignaturePhoto {
		missing = append(missing, "客户签名照")
	}
	if !images.ScenePhoto {
		missing = append(missing, "开户场景照")
	}
	if !images.IDCardHoldPhoto {
		missing = append(missing, "手持身份证照")
	}
	if !images.BankCardHoldPhoto {
		missing = append(missing, "手持银行卡照")
	}

	if len(missing) > 0 {
		return false, fmt.Sprintf("缺少影像资料：%s", strings.Join(missing, "、"))
	}
	return true, ""
}

func (s *ReviewService) checkArchiveComplete(id int) (bool, string) {
	archive, err := s.reviewRepo.GetArchive(id)
	if err != nil {
		return false, "复核归档信息查询失败"
	}

	if archive.ReviewOpinion == "" {
		return false, "复核归档信息不完整：缺少复核意见"
	}
	if archive.ArchiveStatus != "completed" {
		return false, "复核归档信息不完整：归档状态未完成"
	}
	if archive.ArchiveNumber == "" {
		return false, "复核归档信息不完整：缺少归档编号"
	}
	return true, ""
}

func (s *ReviewService) checkTimeout(id int) (bool, error) {
	review, err := s.reviewRepo.GetByID(id)
	if err != nil {
		return false, err
	}
	return time.Now().After(review.Deadline), nil
}

func (s *ReviewService) UpdateStatus(id int, req *dto.UpdateStatusRequest, username, role string) error {
	review, err := s.reviewRepo.GetByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return NewServiceError(CodeNotFound, "开户复核单不存在")
		}
		return err
	}

	if review.Version != req.Version {
		return NewServiceError(CodeStatusConflict, "单据状态已变更，请刷新后重试")
	}

	isTimeout, _ := s.checkTimeout(id)

	if req.TargetStatus == "processing" {
		if role != "specialist" {
			return NewServiceError(CodeForbidden, "只有合规专员可以开始处理")
		}
		if review.Status != "pending" && review.Status != "rejected" {
			return NewServiceError(CodeInvalidStatus, "当前状态不允许开始处理，仅待派发或退回补正状态可开始处理")
		}
		if isTimeout {
			return NewServiceError(CodeTimeout, "该单据已超时，请先标记超时处理后再操作")
		}
	}

	if req.TargetStatus == "closed" {
		if role != "manager" {
			return NewServiceError(CodeForbidden, "只有营业部经理可以复核关闭")
		}
		if review.Status != "processing" {
			return NewServiceError(CodeInvalidStatus, "当前状态不允许复核关闭，仅处理中状态可复核关闭")
		}

		if complete, msg := s.checkMaterialsComplete(id); !complete {
			return NewServiceError(CodeMissingMaterials, msg)
		}
		if complete, msg := s.checkImagesComplete(id); !complete {
			return NewServiceError(CodeMissingImages, msg)
		}
		if complete, msg := s.checkArchiveComplete(id); !complete {
			return NewServiceError(CodeMissingArchive, msg)
		}
	}

	if req.TargetStatus == "rejected" {
		if role != "specialist" && role != "manager" {
			return NewServiceError(CodeForbidden, "只有合规专员或经理可以退回补正")
		}
		if review.Status != "processing" {
			return NewServiceError(CodeInvalidStatus, "当前状态不允许退回补正，仅处理中状态可退回")
		}
		if req.RejectReason == "" {
			return NewServiceError(CodeRejected, "已退回补正，请填写详细的退回原因")
		}
	}

	currentHandler := review.CurrentHandler
	now := time.Now()
	updates := map[string]interface{}{
		"updated_at": now,
	}

	if req.TargetStatus == "processing" {
		currentHandler = username
		updates["processor"] = username
		updates["processing_time"] = &now
		if req.ProcessingResult != "" {
			updates["processing_result"] = req.ProcessingResult
		}
	} else if req.TargetStatus == "closed" {
		currentHandler = username
	} else if req.TargetStatus == "rejected" {
		currentHandler = review.Creator
	}

	var exceptionTags []string
	json.Unmarshal([]byte(review.ExceptionTags), &exceptionTags)

	tagSet := make(map[string]bool)
	for _, t := range exceptionTags {
		tagSet[t] = true
	}

	if req.TargetStatus == "rejected" {
		tagSet["缺料"] = true
		tagSet["退回"] = true
	} else if req.TargetStatus == "closed" {
		delete(tagSet, "缺料")
		delete(tagSet, "超时")
		delete(tagSet, "退回")
	} else if req.TargetStatus == "processing" {
		delete(tagSet, "退回")
	}

	newTags := make([]string, 0, len(tagSet))
	for t := range tagSet {
		newTags = append(newTags, t)
	}
	newTagsJSON, _ := json.Marshal(newTags)

	newVersion := review.Version + 1

	updates["status"] = req.TargetStatus
	updates["reject_reason"] = req.RejectReason
	updates["exception_tags"] = string(newTagsJSON)
	updates["version"] = newVersion
	updates["current_handler"] = currentHandler

	err = s.reviewRepo.UpdateStatusV2(id, req.Version, updates)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return NewServiceError(CodeStatusConflict, "单据状态已变更，请刷新后重试")
		}
		return err
	}

	operation := "状态变更"
	if req.TargetStatus == "processing" {
		operation = "开始处理"
	} else if req.TargetStatus == "closed" {
		operation = "复核通过"
	} else if req.TargetStatus == "rejected" {
		operation = "退回补正"
	}

	remark := req.Remark
	if req.TargetStatus == "closed" {
		remark = "顺利办结，资料齐全，符合开户要求"
	}

	user, _ := s.userRepo.GetByUsernameOnly(username)
	userRole := ""
	if user != nil {
		userRole = user.Role
	}

	s.reviewRepo.CreateAuditLog(&model.AuditLog{
		ReviewID:     id,
		Operator:     username,
		OperatorRole: userRole,
		Operation:    operation,
		OldStatus:    review.Status,
		NewStatus:    req.TargetStatus,
		Remark:       remark,
	})

	return nil
}

func (s *ReviewService) SaveMaterials(id int, req *dto.SaveMaterialsRequest, username, role string) error {
	if role != "specialist" && role != "manager" {
		return NewServiceError(CodeForbidden, "只有合规专员或经理可以修改开户资料")
	}

	materials := &model.AccountMaterials{
		IDCardFront:        req.IDCardFront,
		IDCardBack:         req.IDCardBack,
		BankCard:           req.BankCard,
		RiskAssessment:     req.RiskAssessment,
		AccountApplication: req.AccountApplication,
	}

	if err := s.reviewRepo.SaveMaterials(id, materials); err != nil {
		return err
	}

	complete, _ := s.checkMaterialsComplete(id)
	review, _ := s.reviewRepo.GetByID(id)
	var tags []string
	json.Unmarshal([]byte(review.ExceptionTags), &tags)

	tagSet := make(map[string]bool)
	for _, t := range tags {
		tagSet[t] = true
	}

	if complete {
		delete(tagSet, "缺料")
	}

	newTags := make([]string, 0, len(tagSet))
	for t := range tagSet {
		newTags = append(newTags, t)
	}
	newTagsJSON, _ := json.Marshal(newTags)
	s.reviewRepo.UpdateExceptionTags(id, string(newTagsJSON))

	s.reviewRepo.CreateAuditLog(&model.AuditLog{
		ReviewID:  id,
		Operator:  username,
		Operation: "更新开户资料",
		OldStatus: review.Status,
		NewStatus: review.Status,
		Remark:    "开户资料已更新",
	})

	return nil
}

func (s *ReviewService) SaveImages(id int, req *dto.SaveImagesRequest, username, role string) error {
	if role != "specialist" && role != "manager" {
		return NewServiceError(CodeForbidden, "只有合规专员或经理可以修改影像资料")
	}

	images := &model.ImageMaterials{
		SignaturePhoto:    req.SignaturePhoto,
		ScenePhoto:        req.ScenePhoto,
		IDCardHoldPhoto:   req.IDCardHoldPhoto,
		BankCardHoldPhoto: req.BankCardHoldPhoto,
	}

	if err := s.reviewRepo.SaveImages(id, images); err != nil {
		return err
	}

	complete, _ := s.checkImagesComplete(id)
	review, _ := s.reviewRepo.GetByID(id)
	var tags []string
	json.Unmarshal([]byte(review.ExceptionTags), &tags)

	tagSet := make(map[string]bool)
	for _, t := range tags {
		tagSet[t] = true
	}

	if complete {
		matComplete, _ := s.checkMaterialsComplete(id)
		if matComplete {
			delete(tagSet, "缺料")
		}
	}

	newTags := make([]string, 0, len(tagSet))
	for t := range tagSet {
		newTags = append(newTags, t)
	}
	newTagsJSON, _ := json.Marshal(newTags)
	s.reviewRepo.UpdateExceptionTags(id, string(newTagsJSON))

	s.reviewRepo.CreateAuditLog(&model.AuditLog{
		ReviewID:  id,
		Operator:  username,
		Operation: "更新影像资料",
		OldStatus: review.Status,
		NewStatus: review.Status,
		Remark:    "影像资料已更新",
	})

	return nil
}

func (s *ReviewService) SaveArchive(id int, req *dto.SaveArchiveRequest, username, role string) error {
	if role != "manager" {
		return NewServiceError(CodeForbidden, "只有营业部经理可以修改复核归档")
	}

	now := time.Now()
	archive := &model.ReviewArchive{
		ReviewOpinion:   req.ReviewOpinion,
		ArchiveStatus:   req.ArchiveStatus,
		ArchiveNumber:   req.ArchiveNumber,
		ArchiveLocation: req.ArchiveLocation,
		Reviewer:        username,
		ReviewTime:      &now,
	}

	if err := s.reviewRepo.SaveArchive(id, archive); err != nil {
		return err
	}

	review, _ := s.reviewRepo.GetByID(id)
	s.reviewRepo.CreateAuditLog(&model.AuditLog{
		ReviewID:  id,
		Operator:  username,
		Operation: "更新复核归档",
		OldStatus: review.Status,
		NewStatus: review.Status,
		Remark:    "复核归档已更新：" + req.ArchiveNumber + " - " + req.ArchiveLocation,
	})

	return nil
}

func (s *ReviewService) GetAuditLogs(id int, username, role string) ([]dto.AuditLogInfo, error) {
	logs, err := s.reviewRepo.GetAuditLogs(id)
	if err != nil {
		return nil, err
	}

	logInfos := make([]dto.AuditLogInfo, 0, len(logs))
	for _, l := range logs {
		logInfos = append(logInfos, dto.AuditLogInfo{
			ID:           l.ID,
			Operator:     l.Operator,
			OperatorRole: l.OperatorRole,
			Operation:    l.Operation,
			OldStatus:    l.OldStatus,
			NewStatus:    l.NewStatus,
			Remark:       l.Remark,
			CreatedAt:    l.CreatedAt.Format("2006-01-02 15:04:05"),
			IPAddress:    l.IPAddress,
		})
	}

	return logInfos, nil
}

type BatchService struct {
	batchRepo  *repository.BatchRepository
	reviewRepo *repository.ReviewRepository
	userRepo   *repository.UserRepository
}

func NewBatchService(db *gorm.DB) *BatchService {
	return &BatchService{
		batchRepo:  repository.NewBatchRepository(db),
		reviewRepo: repository.NewReviewRepository(db),
		userRepo:   repository.NewUserRepository(db),
	}
}

func (s *BatchService) Import(file io.Reader, filename, username, role string) (*dto.BatchImportResponse, error) {
	if role != "advisor" && role != "manager" {
		return nil, NewServiceError(CodeForbidden, "只有理财顾问或经理可以批量导入")
	}

	user, err := s.userRepo.GetByUsernameOnly(username)
	if err != nil {
		return nil, err
	}

	reader := csv.NewReader(file)
	reader.FieldsPerRecord = -1

	headers, err := reader.Read()
	if err != nil {
		return nil, fmt.Errorf("CSV文件读取失败: %w", err)
	}

	colMap := make(map[string]int)
	for i, h := range headers {
		colMap[strings.TrimSpace(h)] = i
	}

	requiredCols := []string{"客户姓名", "身份证号", "优先级", "截止日期"}
	for _, col := range requiredCols {
		if _, ok := colMap[col]; !ok {
			return nil, fmt.Errorf("CSV文件缺少必要列: %s", col)
		}
	}

	batchNo := fmt.Sprintf("BAT%s%s", time.Now().Format("20060102"), strings.ToUpper(uuid.New().String()[:4]))

	var rows [][]string
	for {
		record, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			continue
		}
		rows = append(rows, record)
	}

	batch := &model.BatchImport{
		BatchNo:    batchNo,
		FileName:   filename,
		TotalCount: len(rows),
		Operator:   username,
		Status:     "processing",
	}

	if err := s.batchRepo.Create(batch); err != nil {
		return nil, NewServiceError(CodeDBError, "创建批次记录失败")
	}

	successCount := 0
	failCount := 0
	failDetails := make([]dto.FailDetail, 0)
	exceptionTagsEmpty, _ := json.Marshal([]string{})

	for rowIdx, row := range rows {
		rowNum := rowIdx + 2

		customerName := strings.TrimSpace(row[colMap["客户姓名"]])
		idCard := strings.TrimSpace(row[colMap["身份证号"]])
		priority := strings.TrimSpace(row[colMap["优先级"]])
		deadlineStr := strings.TrimSpace(row[colMap["截止日期"]])

		if customerName == "" || idCard == "" || priority == "" || deadlineStr == "" {
			failCount++
			failDetails = append(failDetails, dto.FailDetail{
				Row:       rowNum,
				Content:   strings.Join(row, ","),
				Reason:    "必填字段不能为空",
				ErrorCode: int(CodeDataValidation),
			})
			continue
		}

		if priority != "high" && priority != "medium" && priority != "low" {
			priorityMap := map[string]string{"高": "high", "中": "medium", "低": "low"}
			if p, ok := priorityMap[priority]; ok {
				priority = p
			} else {
				failCount++
				failDetails = append(failDetails, dto.FailDetail{
					Row:       rowNum,
					Content:   strings.Join(row, ","),
					Reason:    "优先级值无效，应为 high/medium/low 或 高/中/低",
					ErrorCode: int(CodeDataValidation),
				})
				continue
			}
		}

		deadline, err := time.ParseInLocation("2006-01-02", deadlineStr, time.Local)
		if err != nil {
			failCount++
			failDetails = append(failDetails, dto.FailDetail{
				Row:       rowNum,
				Content:   strings.Join(row, ","),
				Reason:    "截止日期格式错误，应为 YYYY-MM-DD",
				ErrorCode: int(CodeDataValidation),
			})
			continue
		}

		orderNo := fmt.Sprintf("REV%s%04d", time.Now().Format("200601"), (successCount+1)*100+rowIdx)

		responsiblePerson := user.Name
		if idx, ok := colMap["责任人"]; ok && idx < len(row) {
			if v := strings.TrimSpace(row[idx]); v != "" {
				responsiblePerson = v
			}
		}

		auditRemark := ""
		if idx, ok := colMap["备注"]; ok && idx < len(row) {
			auditRemark = strings.TrimSpace(row[idx])
		}

		review := &model.AccountReview{
			OrderNo:           orderNo,
			CustomerName:      customerName,
			IDCard:            idCard,
			Priority:          priority,
			Status:            "pending",
			Creator:           username,
			CurrentHandler:    "specialist",
			Deadline:          deadline,
			ResponsiblePerson: responsiblePerson,
			ExceptionTags:     string(exceptionTagsEmpty),
			AuditRemark:       auditRemark,
			Version:           1,
			BatchID:           batch.ID,
			BatchNo:           batchNo,
		}

		if err := s.reviewRepo.Create(review); err != nil {
			failCount++
			failDetails = append(failDetails, dto.FailDetail{
				Row:       rowNum,
				Content:   strings.Join(row, ","),
				Reason:    fmt.Sprintf("创建失败: %s", err.Error()),
				ErrorCode: int(CodeDBError),
			})
			continue
		}

		userRole := ""
		if user != nil {
			userRole = user.Role
		}

		s.reviewRepo.CreateAuditLog(&model.AuditLog{
			ReviewID:     review.ID,
			Operator:     username,
			OperatorRole: userRole,
			Operation:    "创建单据",
			NewStatus:    "pending",
			Remark:       fmt.Sprintf("批量导入创建，批次号: %s", batchNo),
			IPAddress:    "127.0.0.1",
		})

		successCount++
	}

	batch.SuccessCount = successCount
	batch.FailCount = failCount
	batch.Status = "completed"

	failDetailsJSON, _ := json.Marshal(failDetails)
	batch.FailDetails = string(failDetailsJSON)

	if err := s.batchRepo.Update(batch); err != nil {
		return nil, NewServiceError(CodeDBError, "更新批次记录失败")
	}

	return &dto.BatchImportResponse{
		BatchID:      batch.ID,
		BatchNo:      batchNo,
		TotalCount:   len(rows),
		SuccessCount: successCount,
		FailCount:    failCount,
		Details:      failDetails,
		ImportTime:   batch.CreatedAt.Format("2006-01-02 15:04:05"),
		ImportedBy:   username,
	}, nil
}

func (s *BatchService) GetResult(id int, username, role string) (*dto.BatchImportResponse, error) {
	if role != "advisor" && role != "manager" {
		return nil, NewServiceError(CodeForbidden, "只有理财顾问或经理可以查看导入结果")
	}

	batch, err := s.batchRepo.GetByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, NewServiceError(CodeNotFound, "批次不存在")
		}
		return nil, err
	}

	var details []dto.FailDetail
	json.Unmarshal([]byte(batch.FailDetails), &details)

	return &dto.BatchImportResponse{
		BatchID:      batch.ID,
		BatchNo:      batch.BatchNo,
		TotalCount:   batch.TotalCount,
		SuccessCount: batch.SuccessCount,
		FailCount:    batch.FailCount,
		Details:      details,
	}, nil
}

type AuditService struct {
	auditRepo  *repository.AuditRepository
	reviewRepo *repository.ReviewRepository
}

func NewAuditService(db *gorm.DB) *AuditService {
	return &AuditService{
		auditRepo:  repository.NewAuditRepository(db),
		reviewRepo: repository.NewReviewRepository(db),
	}
}

func (s *AuditService) GetStats(username, role string) (*dto.AuditStatsResponse, error) {
	if role != "manager" {
		return nil, NewServiceError(CodeForbidden, "只有营业部经理可以查看审计统计")
	}

	total, pending, processing, closed, err := s.auditRepo.GetStats()
	if err != nil {
		return nil, err
	}

	timeoutCount, _ := s.auditRepo.CountByExceptionTag("超时")
	missingCount, _ := s.auditRepo.CountByExceptionTag("缺料")

	exceptionStats := map[string]int{
		"缺料": int(missingCount),
		"超时": int(timeoutCount),
	}

	return &dto.AuditStatsResponse{
		TotalCount:      int(total),
		PendingCount:    int(pending),
		ProcessingCount: int(processing),
		ClosedCount:     int(closed),
		TimeoutCount:    int(timeoutCount),
		MissingCount:    int(missingCount),
		ExceptionStats:  exceptionStats,
	}, nil
}

func (s *AuditService) GetLogs(query *dto.AuditLogQuery, username, role string) (*dto.AuditLogListResponse, error) {
	if role != "manager" {
		return nil, NewServiceError(CodeForbidden, "只有营业部经理可以查看审计日志")
	}

	logs, total, err := s.auditRepo.GetLogs(query.Operator, query.StartTime, query.EndTime, query.Page, query.PageSize)
	if err != nil {
		return nil, err
	}

	details := make([]dto.AuditLogDetail, 0, len(logs))
	for _, l := range logs {
		review, _ := s.auditRepo.GetReviewByID(l.ReviewID)
		detail := dto.AuditLogDetail{
			ID:           l.ID,
			ReviewID:     l.ReviewID,
			Operator:     l.Operator,
			OperatorRole: l.OperatorRole,
			Operation:    l.Operation,
			OldStatus:    l.OldStatus,
			NewStatus:    l.NewStatus,
			Remark:       l.Remark,
			CreatedAt:    l.CreatedAt.Format("2006-01-02 15:04:05"),
			IPAddress:    l.IPAddress,
		}
		if review != nil {
			detail.OrderNo = review.OrderNo
			detail.CustomerName = review.CustomerName
		}
		details = append(details, detail)
	}

	return &dto.AuditLogListResponse{
		List:  details,
		Total: total,
	}, nil
}
