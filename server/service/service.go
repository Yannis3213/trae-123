package service

import (
	"errors"
	"time"

	"guide-dispatch-server/model"
	"guide-dispatch-server/repository"

	"golang.org/x/crypto/bcrypt"
)

type Service struct {
	repo *repository.Repository
}

func NewService(repo *repository.Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) Login(username, password string) (*model.User, error) {
	user, err := s.repo.GetUserByUsername(username)
	if err != nil {
		return nil, errors.New("invalid credentials")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return nil, errors.New("invalid credentials")
	}

	return user, nil
}

func (s *Service) GetUserByID(id int64) (*model.User, error) {
	return s.repo.GetUserByID(id)
}

func (s *Service) RefreshExpiryStatuses() error {
	return s.repo.UpdateExpiryStatuses()
}

func (s *Service) ListDispatches(q model.DispatchListQuery) ([]model.GuideDispatch, int, error) {
	if err := s.RefreshExpiryStatuses(); err != nil {
		return nil, 0, err
	}
	return s.repo.ListDispatches(q)
}

func (s *Service) GetDispatchDetail(id int64) (*model.DispatchDetail, error) {
	if err := s.RefreshExpiryStatuses(); err != nil {
		return nil, err
	}

	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		return nil, err
	}

	di, err := s.repo.GetDispatchInfo(id)
	if err != nil {
		return nil, err
	}

	ic, err := s.repo.GetItineraryConfirmation(id)
	if err != nil {
		return nil, err
	}

	pe, err := s.repo.GetPostEvaluation(id)
	if err != nil {
		return nil, err
	}

	attachments, err := s.repo.GetAttachments(id)
	if err != nil {
		return nil, err
	}

	trails, err := s.repo.GetAuditTrails(id)
	if err != nil {
		return nil, err
	}

	return &model.DispatchDetail{
		GuideDispatch:         *d,
		DispatchInfo:          *di,
		ItineraryConfirmation: ic,
		PostEvaluation:        pe,
		Attachments:           attachments,
		AuditTrails:           trails,
	}, nil
}

func (s *Service) createTrail(dispatchID int64, userID int64, action, detail string) {
	user, _ := s.repo.GetUserByID(userID)
	operatorName := ""
	operatorRole := ""
	if user != nil {
		operatorName = user.DisplayName
		operatorRole = user.Role
	}
	trail := &model.AuditTrail{
		DispatchID:   dispatchID,
		Operator:     operatorName,
		OperatorRole: operatorRole,
		Action:       action,
		Detail:       detail,
	}
	s.repo.CreateAuditTrail(trail)
}

func (s *Service) CreateDispatch(req model.CreateDispatchRequest, createdBy int64) (int64, error) {
	user, err := s.repo.GetUserByID(createdBy)
	if err != nil {
		return 0, errors.New("user not found")
	}
	if user.Role != "ops_specialist" {
		return 0, errors.New("only ops_specialist can create dispatches")
	}

	d := &model.GuideDispatch{
		GroupNo:       req.GroupNo,
		GuideName:     req.GuideName,
		GuidePhone:    req.GuidePhone,
		RouteName:     req.RouteName,
		DepartureDate: req.DepartureDate,
		ReturnDate:    req.ReturnDate,
		TouristCount:  req.TouristCount,
		Status:        "pending_correction",
		ExpiryStatus:  "normal",
		DueDate:       req.DueDate,
		CurrentStage:  "dispatch",
		CreatedBy:     createdBy,
	}

	di := &model.DispatchInfo{
		GuideIDCard:    req.GuideIDCard,
		GuideLicenseNo: req.GuideLicenseNo,
		DispatchDate:   req.DispatchDate,
		DispatchRemark: req.DispatchRemark,
	}

	dispatchID, err := s.repo.CreateDispatch(d, di)
	if err != nil {
		return 0, err
	}

	operatorName := ""
	operatorRole := ""
	if user != nil {
		operatorName = user.DisplayName
		operatorRole = user.Role
	}

	trail := &model.AuditTrail{
		DispatchID:   dispatchID,
		Operator:     operatorName,
		OperatorRole: operatorRole,
		Action:       "create",
		Detail:       "创建派单",
	}
	s.repo.CreateAuditTrail(trail)

	return dispatchID, nil
}

func (s *Service) UpdateDispatch(id int64, req model.UpdateDispatchRequest, userID int64) error {
	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		return err
	}

	if d.Status != "pending_correction" {
		err := errors.New("only pending_correction dispatches can be updated")
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}

	user, err := s.repo.GetUserByID(userID)
	if err != nil {
		err := errors.New("user not found")
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}
	if user.Role != "ops_specialist" {
		err := errors.New("only ops_specialist can update dispatches")
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}

	if req.GroupNo != nil {
		d.GroupNo = *req.GroupNo
	}
	if req.GuideName != nil {
		d.GuideName = *req.GuideName
	}
	if req.GuidePhone != nil {
		d.GuidePhone = *req.GuidePhone
	}
	if req.RouteName != nil {
		d.RouteName = *req.RouteName
	}
	if req.DepartureDate != nil {
		d.DepartureDate = *req.DepartureDate
	}
	if req.ReturnDate != nil {
		d.ReturnDate = *req.ReturnDate
	}
	if req.TouristCount != nil {
		d.TouristCount = *req.TouristCount
	}
	if req.DueDate != nil {
		d.DueDate = *req.DueDate
	}

	if err := s.repo.UpdateDispatch(d); err != nil {
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}

	di, err := s.repo.GetDispatchInfo(id)
	if err != nil {
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}
	if req.GuideIDCard != nil {
		di.GuideIDCard = *req.GuideIDCard
	}
	if req.GuideLicenseNo != nil {
		di.GuideLicenseNo = *req.GuideLicenseNo
	}
	if req.DispatchDate != nil {
		di.DispatchDate = *req.DispatchDate
	}
	if req.DispatchRemark != nil {
		di.DispatchRemark = *req.DispatchRemark
	}

	if err := s.repo.UpdateDispatchInfo(di); err != nil {
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}

	operatorName := ""
	operatorRole := ""
	if user != nil {
		operatorName = user.DisplayName
		operatorRole = user.Role
	}

	trail := &model.AuditTrail{
		DispatchID:   id,
		Operator:     operatorName,
		OperatorRole: operatorRole,
		Action:       "update",
		Detail:       "补正更新派单信息",
	}
	s.repo.CreateAuditTrail(trail)

	return nil
}

func (s *Service) SubmitDispatch(id int64, userID int64) error {
	user, err := s.repo.GetUserByID(userID)
	if err != nil {
		err := errors.New("user not found")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if user.Role != "ops_specialist" {
		err := errors.New("only ops_specialist can submit dispatches")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	if d.Status != "pending_correction" {
		err := errors.New("only pending_correction dispatches can be submitted")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	if d.GroupNo == "" {
		err := errors.New("group_no is required")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if d.GuideName == "" {
		err := errors.New("guide_name is required")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if d.RouteName == "" {
		err := errors.New("route_name is required")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if d.DepartureDate == "" {
		err := errors.New("departure_date is required")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if d.DueDate == "" {
		err := errors.New("due_date is required")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	di, err := s.repo.GetDispatchInfo(id)
	if err != nil {
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}
	if di.GuideIDCard == "" {
		err := errors.New("guide_id_card is required before submission")
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	d.Status = "under_review"
	d.CurrentStage = "confirmation"
	if err := s.repo.UpdateDispatch(d); err != nil {
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	operatorName := ""
	operatorRole := ""
	if user != nil {
		operatorName = user.DisplayName
		operatorRole = user.Role
	}

	trail := &model.AuditTrail{
		DispatchID:   id,
		Operator:     operatorName,
		OperatorRole: operatorRole,
		Action:       "submit",
		Detail:       "提交派单待复核",
	}
	s.repo.CreateAuditTrail(trail)

	return nil
}

func (s *Service) ReviewDispatch(id int64, req model.ReviewRequest, userID int64) error {
	user, err := s.repo.GetUserByID(userID)
	if err != nil {
		err := errors.New("user not found")
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	if user.Role != "guide_supervisor" {
		err := errors.New("only guide_supervisor can review dispatches")
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	if d.Status != "under_review" {
		err := errors.New("only under_review dispatches can be reviewed")
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	ic, _ := s.repo.GetItineraryConfirmation(id)
	if ic != nil {
		err := errors.New("this dispatch has already been reviewed")
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	now := time.Now().Format("2006-01-02")
	confirmation := &model.ItineraryConfirmation{
		DispatchID:         id,
		ConfirmationDate:   now,
		ConfirmedBy:        user.DisplayName,
		ConfirmationRemark: req.Remark,
		IsConfirmed:        req.Passed,
	}
	if err := s.repo.CreateItineraryConfirmation(confirmation); err != nil {
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	if req.Passed {
		d.CurrentStage = "evaluation"
	} else {
		d.Status = "pending_correction"
		d.CurrentStage = "dispatch"
	}

	if err := s.repo.UpdateDispatch(d); err != nil {
		s.createTrail(id, userID, "review_failed", "复核失败："+err.Error())
		return err
	}

	action := "review_pass"
	detail := "复核通过"
	if !req.Passed {
		action = "review_reject"
		detail = "复核未通过"
	}
	if req.Remark != "" {
		detail = detail + "：" + req.Remark
	}

	trail := &model.AuditTrail{
		DispatchID:   id,
		Operator:     user.DisplayName,
		OperatorRole: user.Role,
		Action:       action,
		Detail:       detail,
	}
	s.repo.CreateAuditTrail(trail)

	return nil
}

func (s *Service) ConfirmDispatch(id int64, req model.ConfirmRequest, userID int64) error {
	user, err := s.repo.GetUserByID(userID)
	if err != nil {
		err := errors.New("user not found")
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	if user.Role != "ops_manager" {
		err := errors.New("only ops_manager can confirm dispatches")
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	if d.Status != "under_review" {
		err := errors.New("only under_review dispatches can be confirmed")
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	if d.CurrentStage != "evaluation" {
		err := errors.New("dispatch must be in evaluation stage before confirmation")
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	d.Status = "completed"
	if err := s.repo.UpdateDispatch(d); err != nil {
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	now := time.Now().Format("2006-01-02")
	evaluation := &model.PostEvaluation{
		DispatchID:        id,
		EvaluationScore:   0,
		EvaluationContent: req.Remark,
		Evaluator:         user.DisplayName,
		EvaluationDate:    now,
	}
	if err := s.repo.CreatePostEvaluation(evaluation); err != nil {
		s.createTrail(id, userID, "confirm_failed", "确认失败："+err.Error())
		return err
	}

	action := "confirm"
	detail := "确认完成"
	if req.Remark != "" {
		detail = detail + "：" + req.Remark
	}

	trail := &model.AuditTrail{
		DispatchID:   id,
		Operator:     user.DisplayName,
		OperatorRole: user.Role,
		Action:       action,
		Detail:       detail,
	}
	s.repo.CreateAuditTrail(trail)

	return nil
}

func (s *Service) ReturnDispatch(id int64, reason string, userID int64) error {
	user, err := s.repo.GetUserByID(userID)
	if err != nil {
		err := errors.New("user not found")
		s.createTrail(id, userID, "return_failed", "退回失败："+err.Error())
		return err
	}

	if user.Role != "guide_supervisor" && user.Role != "ops_manager" {
		err := errors.New("only guide_supervisor or ops_manager can return dispatches")
		s.createTrail(id, userID, "return_failed", "退回失败："+err.Error())
		return err
	}

	d, err := s.repo.GetDispatchByID(id)
	if err != nil {
		s.createTrail(id, userID, "return_failed", "退回失败："+err.Error())
		return err
	}

	if d.Status != "under_review" {
		err := errors.New("only under_review dispatches can be returned")
		s.createTrail(id, userID, "return_failed", "退回失败："+err.Error())
		return err
	}

	d.Status = "pending_correction"
	d.CurrentStage = "dispatch"
	if err := s.repo.UpdateDispatch(d); err != nil {
		s.createTrail(id, userID, "return_failed", "退回失败："+err.Error())
		return err
	}

	trail := &model.AuditTrail{
		DispatchID:   id,
		Operator:     user.DisplayName,
		OperatorRole: user.Role,
		Action:       "return",
		Detail:       "退回补正：" + reason,
	}
	s.repo.CreateAuditTrail(trail)

	return nil
}

func (s *Service) BatchSubmit(ids []int64, userID int64) []model.BatchResult {
	var results []model.BatchResult
	for _, id := range ids {
		err := s.SubmitDispatch(id, userID)
		result := model.BatchResult{ID: id}
		if err != nil {
			result.Success = false
			result.Reason = err.Error()
		} else {
			result.Success = true
		}
		results = append(results, result)
	}
	return results
}

func (s *Service) BatchReturn(ids []int64, reason string, userID int64) []model.BatchResult {
	var results []model.BatchResult
	for _, id := range ids {
		err := s.ReturnDispatch(id, reason, userID)
		result := model.BatchResult{ID: id}
		if err != nil {
			result.Success = false
			result.Reason = err.Error()
		} else {
			result.Success = true
		}
		results = append(results, result)
	}
	return results
}

func (s *Service) GetStats() (*model.StatsResponse, error) {
	if err := s.RefreshExpiryStatuses(); err != nil {
		return nil, err
	}
	return s.repo.GetStats()
}

func (s *Service) CreateAttachment(dispatchID int64, fileName, filePath string, fileSize int64, uploadedBy int64) (*model.Attachment, error) {
	a := &model.Attachment{
		DispatchID: dispatchID,
		FileName:   fileName,
		FilePath:   filePath,
		FileSize:   fileSize,
		UploadedBy: uploadedBy,
	}

	if err := s.repo.CreateAttachment(a); err != nil {
		return nil, err
	}

	user, _ := s.repo.GetUserByID(uploadedBy)
	operatorName := ""
	operatorRole := ""
	if user != nil {
		operatorName = user.DisplayName
		operatorRole = user.Role
	}

	trail := &model.AuditTrail{
		DispatchID:   dispatchID,
		Operator:     operatorName,
		OperatorRole: operatorRole,
		Action:       "upload_attachment",
		Detail:       "上传附件：" + fileName,
	}
	s.repo.CreateAuditTrail(trail)

	return a, nil
}

func (s *Service) GetAuditTrails(dispatchID int64) ([]model.AuditTrail, error) {
	return s.repo.GetAuditTrails(dispatchID)
}
