package service

import (
	"errors"
	"regexp"
	"strings"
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

type dispatchValidationData struct {
	GroupNo        string
	GuideName      string
	GuidePhone     string
	RouteName      string
	DepartureDate  string
	ReturnDate     string
	TouristCount   int
	DueDate        string
	GuideIDCard    string
	GuideLicenseNo string
}

func (s *Service) validateDispatch(req interface{}, isSubmitting bool) *model.ValidationError {
	var data dispatchValidationData

	switch v := req.(type) {
	case model.CreateDispatchRequest:
		data = dispatchValidationData{
			GroupNo:        v.GroupNo,
			GuideName:      v.GuideName,
			GuidePhone:     v.GuidePhone,
			RouteName:      v.RouteName,
			DepartureDate:  v.DepartureDate,
			ReturnDate:     v.ReturnDate,
			TouristCount:   v.TouristCount,
			DueDate:        v.DueDate,
			GuideIDCard:    v.GuideIDCard,
			GuideLicenseNo: v.GuideLicenseNo,
		}
	case model.UpdateDispatchRequest:
		data = dispatchValidationData{
			GroupNo:        stringOrNil(v.GroupNo),
			GuideName:      stringOrNil(v.GuideName),
			GuidePhone:     stringOrNil(v.GuidePhone),
			RouteName:      stringOrNil(v.RouteName),
			DepartureDate:  stringOrNil(v.DepartureDate),
			ReturnDate:     stringOrNil(v.ReturnDate),
			TouristCount:   intOrNil(v.TouristCount),
			DueDate:        stringOrNil(v.DueDate),
			GuideIDCard:    stringOrNil(v.GuideIDCard),
			GuideLicenseNo: stringOrNil(v.GuideLicenseNo),
		}
	case dispatchValidationData:
		data = v
	default:
		return &model.ValidationError{
			Errors: []model.FieldError{{Field: "request", Message: "invalid request type"}},
		}
	}

	var errors []model.FieldError
	dateRegex := regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	phoneRegex := regexp.MustCompile(`^\d{11}$`)
	idCardRegex := regexp.MustCompile(`^\d{17}[\dXx]$`)

	if data.GroupNo == "" {
		errors = append(errors, model.FieldError{Field: "group_no", Message: "required"})
	} else if len(data.GroupNo) > 50 {
		errors = append(errors, model.FieldError{Field: "group_no", Message: "max 50 chars"})
	}

	if data.GuideName == "" {
		errors = append(errors, model.FieldError{Field: "guide_name", Message: "required"})
	} else if len(data.GuideName) > 50 {
		errors = append(errors, model.FieldError{Field: "guide_name", Message: "max 50 chars"})
	}

	if data.GuidePhone == "" {
		errors = append(errors, model.FieldError{Field: "guide_phone", Message: "required"})
	} else if len(data.GuidePhone) > 20 {
		errors = append(errors, model.FieldError{Field: "guide_phone", Message: "max 20 chars"})
	} else if !phoneRegex.MatchString(data.GuidePhone) {
		errors = append(errors, model.FieldError{Field: "guide_phone", Message: "must be 11 digits"})
	}

	if data.RouteName == "" {
		errors = append(errors, model.FieldError{Field: "route_name", Message: "required"})
	} else if len(data.RouteName) > 100 {
		errors = append(errors, model.FieldError{Field: "route_name", Message: "max 100 chars"})
	}

	if data.DepartureDate == "" {
		errors = append(errors, model.FieldError{Field: "departure_date", Message: "required"})
	} else if !dateRegex.MatchString(data.DepartureDate) {
		errors = append(errors, model.FieldError{Field: "departure_date", Message: "must be YYYY-MM-DD format"})
	}

	if data.ReturnDate == "" {
		errors = append(errors, model.FieldError{Field: "return_date", Message: "required"})
	} else if !dateRegex.MatchString(data.ReturnDate) {
		errors = append(errors, model.FieldError{Field: "return_date", Message: "must be YYYY-MM-DD format"})
	} else if data.DepartureDate != "" && data.ReturnDate < data.DepartureDate {
		errors = append(errors, model.FieldError{Field: "return_date", Message: "must be >= departure_date"})
	}

	if data.TouristCount <= 0 {
		errors = append(errors, model.FieldError{Field: "tourist_count", Message: "must be > 0"})
	} else if data.TouristCount > 100 {
		errors = append(errors, model.FieldError{Field: "tourist_count", Message: "must be <= 100"})
	}

	if data.DueDate == "" {
		errors = append(errors, model.FieldError{Field: "due_date", Message: "required"})
	} else if !dateRegex.MatchString(data.DueDate) {
		errors = append(errors, model.FieldError{Field: "due_date", Message: "must be YYYY-MM-DD format"})
	} else if data.DepartureDate != "" && data.DueDate > data.DepartureDate {
		errors = append(errors, model.FieldError{Field: "due_date", Message: "must be <= departure_date"})
	}

	if isSubmitting {
		if data.GuideIDCard == "" {
			errors = append(errors, model.FieldError{Field: "guide_id_card", Message: "required"})
		} else if !idCardRegex.MatchString(data.GuideIDCard) {
			errors = append(errors, model.FieldError{Field: "guide_id_card", Message: "must be 18 digits"})
		}
	}

	if data.GuideLicenseNo == "" {
		errors = append(errors, model.FieldError{Field: "guide_license_no", Message: "required"})
	} else if len(data.GuideLicenseNo) > 50 {
		errors = append(errors, model.FieldError{Field: "guide_license_no", Message: "max 50 chars"})
	}

	if len(errors) > 0 {
		return &model.ValidationError{Errors: errors}
	}
	return nil
}

func stringOrNil(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func intOrNil(i *int) int {
	if i == nil {
		return 0
	}
	return *i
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

	if verr := s.validateDispatch(req, false); verr != nil {
		s.createTrail(0, createdBy, "create_failed", "创建失败：字段校验不通过")
		return 0, verr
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

	di, err := s.repo.GetDispatchInfo(id)
	if err != nil {
		s.createTrail(id, userID, "update_failed", "更新失败："+err.Error())
		return err
	}

	merged := dispatchValidationData{
		GroupNo:        d.GroupNo,
		GuideName:      d.GuideName,
		GuidePhone:     d.GuidePhone,
		RouteName:      d.RouteName,
		DepartureDate:  d.DepartureDate,
		ReturnDate:     d.ReturnDate,
		TouristCount:   d.TouristCount,
		DueDate:        d.DueDate,
		GuideIDCard:    di.GuideIDCard,
		GuideLicenseNo: di.GuideLicenseNo,
	}

	if req.GroupNo != nil {
		merged.GroupNo = *req.GroupNo
	}
	if req.GuideName != nil {
		merged.GuideName = *req.GuideName
	}
	if req.GuidePhone != nil {
		merged.GuidePhone = *req.GuidePhone
	}
	if req.RouteName != nil {
		merged.RouteName = *req.RouteName
	}
	if req.DepartureDate != nil {
		merged.DepartureDate = *req.DepartureDate
	}
	if req.ReturnDate != nil {
		merged.ReturnDate = *req.ReturnDate
	}
	if req.TouristCount != nil {
		merged.TouristCount = *req.TouristCount
	}
	if req.DueDate != nil {
		merged.DueDate = *req.DueDate
	}
	if req.GuideIDCard != nil {
		merged.GuideIDCard = *req.GuideIDCard
	}
	if req.GuideLicenseNo != nil {
		merged.GuideLicenseNo = *req.GuideLicenseNo
	}

	if verr := s.validateDispatch(merged, false); verr != nil {
		s.createTrail(id, userID, "update_failed", "更新失败：字段校验不通过")
		return verr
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

	di, err := s.repo.GetDispatchInfo(id)
	if err != nil {
		s.createTrail(id, userID, "submit_failed", "提交失败："+err.Error())
		return err
	}

	extractFromDB := dispatchValidationData{
		GroupNo:        d.GroupNo,
		GuideName:      d.GuideName,
		GuidePhone:     d.GuidePhone,
		RouteName:      d.RouteName,
		DepartureDate:  d.DepartureDate,
		ReturnDate:     d.ReturnDate,
		TouristCount:   d.TouristCount,
		DueDate:        d.DueDate,
		GuideIDCard:    di.GuideIDCard,
		GuideLicenseNo: di.GuideLicenseNo,
	}

	if verr := s.validateDispatch(extractFromDB, true); verr != nil {
		s.createTrail(id, userID, "submit_failed", "提交失败：字段校验不通过")
		return verr
	}

	if d.ExpiryStatus == "overdue" {
		err := errors.New("cannot submit overdue dispatch")
		s.createTrail(id, userID, "submit_failed", "提交失败：派单已逾期")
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
			if verr, ok := err.(*model.ValidationError); ok {
				var fieldErrs []string
				for _, fe := range verr.Errors {
					fieldErrs = append(fieldErrs, fe.Field+"("+fe.Message+")")
				}
				result.Reason = "字段错误：" + strings.Join(fieldErrs, ", ")
			} else {
				result.Reason = err.Error()
			}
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
	user, err := s.repo.GetUserByID(uploadedBy)
	if err != nil {
		s.createTrail(dispatchID, uploadedBy, "upload_attachment_failed", "上传附件失败：用户不存在")
		return nil, errors.New("user not found")
	}
	if user.Role != "ops_specialist" {
		s.createTrail(dispatchID, uploadedBy, "upload_attachment_failed", "上传附件失败：仅计调专员可上传附件")
		return nil, errors.New("only ops_specialist can upload attachments")
	}

	d, err := s.repo.GetDispatchByID(dispatchID)
	if err != nil {
		s.createTrail(dispatchID, uploadedBy, "upload_attachment_failed", "上传附件失败：派单不存在")
		return nil, errors.New("dispatch not found")
	}
	if d.Status != "pending_correction" {
		s.createTrail(dispatchID, uploadedBy, "upload_attachment_failed", "上传附件失败：仅待补正状态可上传附件")
		return nil, errors.New("only pending_correction dispatches can upload attachments")
	}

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

func (s *Service) CreateAttachmentFailedTrail(dispatchID int64, userID int64, detail string) {
	s.createTrail(dispatchID, userID, "upload_attachment_failed", "上传附件失败："+detail)
}

func (s *Service) GetAuditTrails(dispatchID int64) ([]model.AuditTrail, error) {
	return s.repo.GetAuditTrails(dispatchID)
}
