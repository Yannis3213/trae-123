package service

import (
	"fmt"

	"pest-control-system/internal/middleware"
	"pest-control-system/internal/model"
	"pest-control-system/internal/repository"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type Service struct {
	Repo *repository.Repository
}

func NewService(repo *repository.Repository) *Service {
	return &Service{Repo: repo}
}

func (s *Service) Login(req *model.LoginRequest) (*model.LoginResponse, error) {
	user, err := s.Repo.GetUserByUsername(req.Username)
	if err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}
	if user == nil {
		return nil, fmt.Errorf("用户名或密码错误")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, fmt.Errorf("用户名或密码错误")
	}

	token, err := middleware.GenerateToken(user)
	if err != nil {
		return nil, fmt.Errorf("生成令牌失败: %w", err)
	}

	return &model.LoginResponse{
		Token: token,
		User:  *user,
	}, nil
}

type FormListResult struct {
	Forms []model.PestForm `json:"forms"`
	Total int              `json:"total"`
	Page  int              `json:"page"`
	Size  int              `json:"size"`
}

func (s *Service) ListForms(role, userID, status string, page, size int) (*FormListResult, error) {
	if page <= 0 {
		page = 1
	}
	if size <= 0 {
		size = 10
	}

	forms, total, err := s.Repo.ListForms(role, userID, status, page, size)
	if err != nil {
		return nil, fmt.Errorf("查询表单列表失败: %w", err)
	}
	if forms == nil {
		forms = []model.PestForm{}
	}

	return &FormListResult{
		Forms: forms,
		Total: total,
		Page:  page,
		Size:  size,
	}, nil
}

type FormDetail struct {
	Form        *model.PestForm          `json:"form"`
	Supplements []model.SupplementRecord `json:"supplements"`
	Exceptions  []model.ExceptionRecord  `json:"exceptions"`
}

func (s *Service) GetForm(id string) (*FormDetail, error) {
	form, err := s.Repo.GetFormByID(id)
	if err != nil {
		return nil, fmt.Errorf("查询表单失败: %w", err)
	}
	if form == nil {
		return nil, fmt.Errorf("表单不存在")
	}

	supplements, err := s.Repo.GetSupplementRecords(id)
	if err != nil {
		return nil, fmt.Errorf("查询补充记录失败: %w", err)
	}
	if supplements == nil {
		supplements = []model.SupplementRecord{}
	}

	exceptions, err := s.Repo.GetExceptionRecords(id)
	if err != nil {
		return nil, fmt.Errorf("查询异常记录失败: %w", err)
	}
	if exceptions == nil {
		exceptions = []model.ExceptionRecord{}
	}

	return &FormDetail{
		Form:        form,
		Supplements: supplements,
		Exceptions:  exceptions,
	}, nil
}

func (s *Service) CreateForm(req *model.CreateFormRequest, userID, userName string) (*model.PestForm, error) {
	now := model.NowISO()
	formID := uuid.New().String()

	f := &model.PestForm{
		ID: formID, Title: req.Title, Location: req.Location, PestType: req.PestType,
		Description: req.Description, Severity: req.Severity, Status: "pending_verify",
		CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
		HasException: false, ExceptionType: nil, CreatedBy: userID,
		CreatedAt: now, UpdatedAt: now, Deadline: req.Deadline,
	}

	report := &model.ReportSection{
		ID: uuid.New().String(), FormID: formID, ReporterName: req.ReporterName,
		ReportTime: now, FieldNotes: req.FieldNotes,
	}

	timeline := &model.TimelineEvent{
		ID: uuid.New().String(), FormID: formID, Action: "create",
		FromStatus: "", ToStatus: "pending_verify",
		Operator: userName, OperatorRole: "registrar",
		Comment: "提交虫害报告", CreatedAt: now,
	}

	tx, err := s.Repo.BeginTx()
	if err != nil {
		return nil, fmt.Errorf("开启事务失败: %w", err)
	}
	defer tx.Rollback()

	if err := s.Repo.CreateForm(tx, f); err != nil {
		return nil, fmt.Errorf("创建表单失败: %w", err)
	}
	if err := s.Repo.CreateReportSection(tx, report); err != nil {
		return nil, fmt.Errorf("创建报告段失败: %w", err)
	}
	if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
		return nil, fmt.Errorf("创建时间线失败: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("提交事务失败: %w", err)
	}

	f.Report = report
	return f, nil
}

func (s *Service) AdvanceForm(formID string, req *model.AdvanceRequest, userID, userName, role string) error {
	form, err := s.Repo.GetFormByID(formID)
	if err != nil {
		return fmt.Errorf("查询表单失败: %w", err)
	}
	if form == nil {
		return fmt.Errorf("表单不存在")
	}

	now := model.NowISO()

	switch req.Action {
	case "approve":
		if role != "reviewer" {
			return fmt.Errorf("只有审核员可以审核表单")
		}
		if form.Status != "pending_verify" && form.Status != "verify_complete" {
			return fmt.Errorf("当前状态不允许审核操作")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		var newStatus, newSection string
		if form.Status == "pending_verify" {
			newStatus = "verify_complete"
			newSection = "treatment"
			if req.AdvisorName != "" && req.TreatmentAdvice != "" {
				treatment := &model.TreatmentSection{
					ID: uuid.New().String(), FormID: formID, AdvisorName: req.AdvisorName,
					AdviceTime: now, TreatmentAdvice: req.TreatmentAdvice,
				}
				if err := s.Repo.CreateTreatmentSection(tx, treatment); err != nil {
					return fmt.Errorf("创建防治建议失败: %w", err)
				}
			}
		} else {
			newStatus = "recheck_complete"
			newSection = "recheck"
			if req.RecheckerName != "" && req.RecheckResult != "" {
				isPassed := false
				if req.IsPassed != nil {
					isPassed = *req.IsPassed
				}
				recheck := &model.RecheckSection{
					ID: uuid.New().String(), FormID: formID, RecheckerName: req.RecheckerName,
					RecheckTime: now, RecheckResult: req.RecheckResult, IsPassed: isPassed,
				}
				if err := s.Repo.CreateRecheckSection(tx, recheck); err != nil {
					return fmt.Errorf("创建复核记录失败: %w", err)
				}
			}
		}

		if err := s.Repo.UpdateFormStatus(tx, formID, newStatus, newSection, form.HasException, form.ExceptionType); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "approve",
			FromStatus: form.Status, ToStatus: newStatus,
			Operator: userName, OperatorRole: role,
			Comment: req.Comment, CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		return tx.Commit()

	case "reject":
		if role != "reviewer" {
			return fmt.Errorf("只有审核员可以驳回表单")
		}
		if form.Status != "pending_verify" && form.Status != "verify_complete" {
			return fmt.Errorf("当前状态不允许驳回操作")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		if err := s.Repo.UpdateFormStatus(tx, formID, "verify_failed", "report", true, strPtr("returned")); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "reject",
			FromStatus: form.Status, ToStatus: "verify_failed",
			Operator: userName, OperatorRole: role,
			Comment: req.Comment, CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		exception := &model.ExceptionRecord{
			ID: uuid.New().String(), FormID: formID, ExceptionType: "returned",
			Reason: req.Comment, Operator: userName, CreatedAt: now,
		}
		if err := s.Repo.CreateExceptionRecord(tx, exception); err != nil {
			return fmt.Errorf("创建异常记录失败: %w", err)
		}

		return tx.Commit()

	case "return":
		if role != "reviewer" {
			return fmt.Errorf("只有审核员可以退回表单")
		}
		if form.Status != "pending_verify" && form.Status != "verify_complete" {
			return fmt.Errorf("当前状态不允许退回操作")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		if err := s.Repo.UpdateFormStatus(tx, formID, "verify_failed", "report", true, strPtr("returned")); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "return",
			FromStatus: form.Status, ToStatus: "verify_failed",
			Operator: userName, OperatorRole: role,
			Comment: req.Comment, CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		exception := &model.ExceptionRecord{
			ID: uuid.New().String(), FormID: formID, ExceptionType: "returned",
			Reason: req.Comment, Operator: userName, CreatedAt: now,
		}
		if err := s.Repo.CreateExceptionRecord(tx, exception); err != nil {
			return fmt.Errorf("创建异常记录失败: %w", err)
		}

		return tx.Commit()

	case "archive":
		if role != "approver" {
			return fmt.Errorf("只有审批员可以归档表单")
		}
		if form.Status != "recheck_complete" {
			return fmt.Errorf("只有复核完成的表单可以归档")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		if err := s.Repo.UpdateFormStatus(tx, formID, "archived", "recheck", form.HasException, form.ExceptionType); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "archive",
			FromStatus: form.Status, ToStatus: "archived",
			Operator: userName, OperatorRole: role,
			Comment: req.Comment, CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		return tx.Commit()

	default:
		return fmt.Errorf("不支持的操作: %s", req.Action)
	}
}

func (s *Service) SupplementForm(formID string, req *model.SupplementRequest, userName string) error {
	form, err := s.Repo.GetFormByID(formID)
	if err != nil {
		return fmt.Errorf("查询表单失败: %w", err)
	}
	if form == nil {
		return fmt.Errorf("表单不存在")
	}

	now := model.NowISO()

	tx, err := s.Repo.BeginTx()
	if err != nil {
		return fmt.Errorf("开启事务失败: %w", err)
	}
	defer tx.Rollback()

	supplement := &model.SupplementRecord{
		ID: uuid.New().String(), FormID: formID, Section: req.Section,
		Content: req.Content, Reason: req.Reason, Operator: userName, CreatedAt: now,
	}
	if err := s.Repo.CreateSupplementRecord(tx, supplement); err != nil {
		return fmt.Errorf("创建补充记录失败: %w", err)
	}

	if req.Section == "report" && form.Report != nil {
		newNotes := form.Report.FieldNotes + "\n[补充] " + req.Content
		if err := s.Repo.UpdateReportSection(tx, formID, newNotes); err != nil {
			return fmt.Errorf("更新报告段失败: %w", err)
		}
	}

	timeline := &model.TimelineEvent{
		ID: uuid.New().String(), FormID: formID, Action: "supplement",
		FromStatus: form.Status, ToStatus: form.Status,
		Operator: userName, OperatorRole: "registrar",
		Comment: fmt.Sprintf("补充%s段内容: %s", req.Section, req.Reason), CreatedAt: now,
	}
	if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
		return fmt.Errorf("创建时间线失败: %w", err)
	}

	return tx.Commit()
}

func (s *Service) MarkException(formID string, req *model.ExceptionRequest, userName string) error {
	form, err := s.Repo.GetFormByID(formID)
	if err != nil {
		return fmt.Errorf("查询表单失败: %w", err)
	}
	if form == nil {
		return fmt.Errorf("表单不存在")
	}

	now := model.NowISO()

	tx, err := s.Repo.BeginTx()
	if err != nil {
		return fmt.Errorf("开启事务失败: %w", err)
	}
	defer tx.Rollback()

	if err := s.Repo.UpdateFormStatus(tx, formID, form.Status, form.CurrentSection, true, &req.ExceptionType); err != nil {
		return fmt.Errorf("更新表单状态失败: %w", err)
	}

	exception := &model.ExceptionRecord{
		ID: uuid.New().String(), FormID: formID, ExceptionType: req.ExceptionType,
		Reason: req.Reason, Operator: userName, CreatedAt: now,
	}
	if err := s.Repo.CreateExceptionRecord(tx, exception); err != nil {
		return fmt.Errorf("创建异常记录失败: %w", err)
	}

	timeline := &model.TimelineEvent{
		ID: uuid.New().String(), FormID: formID, Action: "exception",
		FromStatus: form.Status, ToStatus: form.Status,
		Operator: userName, OperatorRole: "reviewer",
		Comment: fmt.Sprintf("标记异常[%s]: %s", req.ExceptionType, req.Reason), CreatedAt: now,
	}
	if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
		return fmt.Errorf("创建时间线失败: %w", err)
	}

	return tx.Commit()
}

func (s *Service) BatchAdvance(req *model.BatchRequest, userID, userName, role string) []model.BatchResult {
	results := make([]model.BatchResult, 0, len(req.FormIDs))

	for _, formID := range req.FormIDs {
		form, err := s.Repo.GetFormByID(formID)
		if err != nil || form == nil {
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: "表单不存在"})
			continue
		}

		if form.IsOverdue {
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: "逾期表单不可批量处理"})
			continue
		}

		advanceReq := &model.AdvanceRequest{Action: req.Action, Comment: "批量处理"}
		for _, item := range req.Items {
			if len(item.AdvisorName) > 0 || len(item.TreatmentAdvice) > 0 {
				advanceReq.AdvisorName = item.AdvisorName
				advanceReq.TreatmentAdvice = item.TreatmentAdvice
			}
			if len(item.RecheckerName) > 0 || len(item.RecheckResult) > 0 {
				advanceReq.RecheckerName = item.RecheckerName
				advanceReq.RecheckResult = item.RecheckResult
				advanceReq.IsPassed = item.IsPassed
			}
		}

		if err := s.AdvanceForm(formID, advanceReq, userID, userName, role); err != nil {
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: err.Error()})
		} else {
			results = append(results, model.BatchResult{FormID: formID, Success: true})
		}
	}

	return results
}

func (s *Service) GetTimeline(formID string) ([]model.TimelineEvent, error) {
	events, err := s.Repo.GetTimelineEvents(formID)
	if err != nil {
		return nil, fmt.Errorf("查询时间线失败: %w", err)
	}
	if events == nil {
		events = []model.TimelineEvent{}
	}
	return events, nil
}

func (s *Service) GetAuditNotes(formID string) ([]model.AuditNote, error) {
	notes, err := s.Repo.GetAuditNotes(formID)
	if err != nil {
		return nil, fmt.Errorf("查询审核备注失败: %w", err)
	}
	if notes == nil {
		notes = []model.AuditNote{}
	}
	return notes, nil
}

func (s *Service) AddAuditNote(formID, content, author, authorRole string) error {
	now := model.NowISO()

	tx, err := s.Repo.BeginTx()
	if err != nil {
		return fmt.Errorf("开启事务失败: %w", err)
	}
	defer tx.Rollback()

	note := &model.AuditNote{
		ID: uuid.New().String(), FormID: formID, Content: content,
		Author: author, AuthorRole: authorRole, CreatedAt: now,
	}
	if err := s.Repo.CreateAuditNote(tx, note); err != nil {
		return fmt.Errorf("创建审核备注失败: %w", err)
	}

	return tx.Commit()
}

func strPtr(s string) *string {
	return &s
}
