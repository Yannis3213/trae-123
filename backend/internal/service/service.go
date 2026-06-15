package service

import (
	"fmt"
	"strings"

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
	Form           *model.PestForm          `json:"form"`
	Supplements    []model.SupplementRecord `json:"supplements"`
	Exceptions     []model.ExceptionRecord  `json:"exceptions"`
	TimelineEvents []model.TimelineEvent    `json:"timeline_events"`
	AuditNotes     []model.AuditNote        `json:"audit_notes"`
}

func (s *Service) GetForm(id, role, userID string) (*FormDetail, error) {
	form, err := s.Repo.GetFormByID(id)
	if err != nil {
		return nil, fmt.Errorf("查询表单失败: %w", err)
	}
	if form == nil {
		return nil, fmt.Errorf("表单不存在")
	}

	switch role {
	case "registrar":
		if form.CreatedBy != userID {
			return nil, fmt.Errorf("无权查看此表单")
		}
	case "reviewer":
		allowed := map[string]bool{
			"pending_verify":  true,
			"verify_failed":   true,
			"verify_complete": true,
		}
		if !allowed[form.Status] {
			return nil, fmt.Errorf("无权查看此表单")
		}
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

	timeline, err := s.Repo.GetTimelineEvents(id)
	if err != nil {
		return nil, fmt.Errorf("查询时间线失败: %w", err)
	}
	if timeline == nil {
		timeline = []model.TimelineEvent{}
	}

	auditNotes, err := s.Repo.GetAuditNotes(id)
	if err != nil {
		return nil, fmt.Errorf("查询审计备注失败: %w", err)
	}
	if auditNotes == nil {
		auditNotes = []model.AuditNote{}
	}

	return &FormDetail{
		Form:           form,
		Supplements:    supplements,
		Exceptions:     exceptions,
		TimelineEvents: timeline,
		AuditNotes:     auditNotes,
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
		if form.Status != "pending_verify" {
			return fmt.Errorf("只有待核验状态的表单可以审核")
		}

		var missingMsg string
		switch form.CurrentSection {
		case "report":
			if strings.TrimSpace(req.AdvisorName) == "" {
				missingMsg = "农技员姓名不能为空"
			} else if strings.TrimSpace(req.TreatmentAdvice) == "" {
				missingMsg = "处置建议内容不能为空"
			}
		case "treatment", "recheck":
			if strings.TrimSpace(req.RecheckerName) == "" {
				missingMsg = "复查人姓名不能为空"
			} else if strings.TrimSpace(req.RecheckResult) == "" {
				missingMsg = "复查结果内容不能为空"
			}
		}
		if missingMsg != "" {
			tx, err := s.Repo.BeginTx()
			if err == nil {
				defer tx.Rollback()
				note := &model.AuditNote{
					ID: uuid.New().String(), FormID: formID,
					Content: fmt.Sprintf("[审核拦截] %s，请补正后重新提交审核", missingMsg),
					Author:  userName, AuthorRole: role, CreatedAt: now,
				}
				if nerr := s.Repo.CreateAuditNote(tx, note); nerr == nil {
					_ = tx.Commit()
				}
			}
			return fmt.Errorf(missingMsg + "（已写入审计备注）")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		var newStatus, newSection string
		var newHasException bool
		var newExceptionType *string
		switch form.CurrentSection {
		case "report":
			newStatus = "pending_verify"
			newSection = "treatment"
			newHasException = form.HasException
			newExceptionType = form.ExceptionType
			treatment := &model.TreatmentSection{
				ID: uuid.New().String(), FormID: formID, AdvisorName: strings.TrimSpace(req.AdvisorName),
				AdviceTime: now, TreatmentAdvice: strings.TrimSpace(req.TreatmentAdvice),
			}
			if err := s.Repo.CreateTreatmentSection(tx, treatment); err != nil {
				return fmt.Errorf("创建处置建议失败: %w", err)
			}
		case "treatment":
			isPassed := true
			if req.IsPassed != nil {
				isPassed = *req.IsPassed
			}
			recheck := &model.RecheckSection{
				ID: uuid.New().String(), FormID: formID, RecheckerName: strings.TrimSpace(req.RecheckerName),
				RecheckTime: now, RecheckResult: strings.TrimSpace(req.RecheckResult), IsPassed: isPassed,
			}
			if err := s.Repo.CreateRecheckSection(tx, recheck); err != nil {
				return fmt.Errorf("创建复查记录失败: %w", err)
			}
			if isPassed {
				newStatus = "pending_verify"
				newSection = "recheck"
				newHasException = form.HasException
				newExceptionType = form.ExceptionType
			} else {
				newStatus = "verify_failed"
				newSection = form.CurrentSection
				newHasException = true
				newExceptionType = strPtr("recheck_failed")
			}
		case "recheck":
			isPassed := true
			if req.IsPassed != nil {
				isPassed = *req.IsPassed
			}
			recheck := &model.RecheckSection{
				ID: uuid.New().String(), FormID: formID, RecheckerName: strings.TrimSpace(req.RecheckerName),
				RecheckTime: now, RecheckResult: strings.TrimSpace(req.RecheckResult), IsPassed: isPassed,
			}
			if err := s.Repo.CreateRecheckSection(tx, recheck); err != nil {
				return fmt.Errorf("创建复查记录失败: %w", err)
			}
			if isPassed {
				newStatus = "verify_complete"
				newSection = "recheck"
				newHasException = form.HasException
				newExceptionType = form.ExceptionType
			} else {
				newStatus = "verify_failed"
				newSection = form.CurrentSection
				newHasException = true
				newExceptionType = strPtr("recheck_failed")
			}
		default:
			return fmt.Errorf("未知的处理段落: %s", form.CurrentSection)
		}

		if err := s.Repo.UpdateFormStatus(tx, formID, newStatus, newSection, newHasException, newExceptionType); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		var timelineComment string
		if newStatus == "verify_failed" {
			timelineComment = fmt.Sprintf("[%s段] 复查未通过，核验失败。%s", sectionLabel(form.CurrentSection), req.Comment)
		} else {
			timelineComment = fmt.Sprintf("[%s段] 通过审核。%s", sectionLabel(form.CurrentSection), req.Comment)
		}
		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "approve",
			FromStatus: form.Status, ToStatus: newStatus,
			Operator: userName, OperatorRole: role,
			Comment: timelineComment, CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		if newStatus == "verify_failed" {
			exception := &model.ExceptionRecord{
				ID: uuid.New().String(), FormID: formID, ExceptionType: "recheck_failed",
				Reason: fmt.Sprintf("复查未通过: %s", req.Comment), Operator: userName, CreatedAt: now,
			}
			if err := s.Repo.CreateExceptionRecord(tx, exception); err != nil {
				return fmt.Errorf("创建异常记录失败: %w", err)
			}
		}

		return tx.Commit()

	case "reject":
		if role != "reviewer" {
			return fmt.Errorf("只有审核员可以驳回表单")
		}
		if form.Status != "pending_verify" {
			return fmt.Errorf("只有待核验状态的表单可以驳回")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		if err := s.Repo.UpdateFormStatus(tx, formID, "verify_failed", form.CurrentSection, true, strPtr("returned")); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "reject",
			FromStatus: form.Status, ToStatus: "verify_failed",
			Operator: userName, OperatorRole: role,
			Comment: fmt.Sprintf("[%s段] 核验驳回。%s", sectionLabel(form.CurrentSection), req.Comment), CreatedAt: now,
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
		if form.Status != "pending_verify" {
			return fmt.Errorf("只有待核验状态的表单可以退回")
		}

		tx, err := s.Repo.BeginTx()
		if err != nil {
			return fmt.Errorf("开启事务失败: %w", err)
		}
		defer tx.Rollback()

		if err := s.Repo.UpdateFormStatus(tx, formID, "verify_failed", form.CurrentSection, true, strPtr("missing_material")); err != nil {
			return fmt.Errorf("更新表单状态失败: %w", err)
		}

		timeline := &model.TimelineEvent{
			ID: uuid.New().String(), FormID: formID, Action: "return",
			FromStatus: form.Status, ToStatus: "verify_failed",
			Operator: userName, OperatorRole: role,
			Comment: fmt.Sprintf("[%s段] 退回补正。%s", sectionLabel(form.CurrentSection), req.Comment), CreatedAt: now,
		}
		if err := s.Repo.CreateTimelineEvent(tx, timeline); err != nil {
			return fmt.Errorf("创建时间线失败: %w", err)
		}

		exception := &model.ExceptionRecord{
			ID: uuid.New().String(), FormID: formID, ExceptionType: "missing_material",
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
		if form.Status != "verify_complete" {
			return fmt.Errorf("只有核验完成的表单可以归档")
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

func sectionLabel(section string) string {
	switch section {
	case "report":
		return "病虫害上报"
	case "treatment":
		return "处置建议"
	case "recheck":
		return "复查登记"
	default:
		return section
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
	if form.Status != "verify_failed" {
		return fmt.Errorf("只有核验失败的表单可以补充材料")
	}

	if strings.TrimSpace(req.Content) == "" {
		return fmt.Errorf("补正内容不能为空")
	}
	if strings.TrimSpace(req.Reason) == "" {
		return fmt.Errorf("补正原因不能为空")
	}

	now := model.NowISO()

	tx, err := s.Repo.BeginTx()
	if err != nil {
		return fmt.Errorf("开启事务失败: %w", err)
	}
	defer tx.Rollback()

	supplement := &model.SupplementRecord{
		ID: uuid.New().String(), FormID: formID, Section: req.Section,
		Content: strings.TrimSpace(req.Content), Reason: strings.TrimSpace(req.Reason), Operator: userName, CreatedAt: now,
	}
	if err := s.Repo.CreateSupplementRecord(tx, supplement); err != nil {
		return fmt.Errorf("创建补充记录失败: %w", err)
	}

	auditNote := &model.AuditNote{
		ID: uuid.New().String(), FormID: formID,
		Content: fmt.Sprintf("[补正] %s段补正材料：原因=%s，内容=%s", sectionLabel(req.Section), strings.TrimSpace(req.Reason), strings.TrimSpace(req.Content)),
		Author:  userName, AuthorRole: "registrar", CreatedAt: now,
	}
	if err := s.Repo.CreateAuditNote(tx, auditNote); err != nil {
		return fmt.Errorf("创建审计备注失败: %w", err)
	}

	if req.Section == "report" && form.Report != nil {
		newNotes := form.Report.FieldNotes + "\n[补充] " + strings.TrimSpace(req.Content)
		if err := s.Repo.UpdateReportSection(tx, formID, newNotes); err != nil {
			return fmt.Errorf("更新报告段失败: %w", err)
		}
	}

	newStatus := "pending_verify"
	newSection := form.CurrentSection
	if newSection == "" {
		newSection = "report"
	}
	if err := s.Repo.UpdateFormStatus(tx, formID, newStatus, newSection, form.HasException, form.ExceptionType); err != nil {
		return fmt.Errorf("更新表单状态失败: %w", err)
	}

	timeline := &model.TimelineEvent{
		ID: uuid.New().String(), FormID: formID, Action: "supplement",
		FromStatus: form.Status, ToStatus: newStatus,
		Operator: userName, OperatorRole: "registrar",
		Comment: fmt.Sprintf("补充%s段材料，原因: %s", req.Section, req.Reason), CreatedAt: now,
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
	now := model.NowISO()

	// 按段预索引 items
	itemBySection := make(map[string]model.BatchItem)
	for _, item := range req.Items {
		itemBySection[item.Section] = item
	}

	for _, formID := range req.FormIDs {
		form, err := s.Repo.GetFormByID(formID)
		if err != nil || form == nil {
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: "表单不存在"})
			continue
		}

		if form.IsOverdue {
			// 逾期单据：写审计备注，返回失败并提示逐单补正
			if tx, terr := s.Repo.BeginTx(); terr == nil {
				defer tx.Rollback()
				note := &model.AuditNote{
					ID: uuid.New().String(), FormID: formID,
					Content: fmt.Sprintf("[批量拦截] 逾期表单不可批量处理，请前往详情页逐单补正后提交"),
					Author:  userName, AuthorRole: role, CreatedAt: now,
				}
				if nerr := s.Repo.CreateAuditNote(tx, note); nerr == nil {
					_ = tx.Commit()
				}
			}
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: "逾期表单不可批量处理，请逐单补正"})
			continue
		}

		// 按当前段精确匹配 item
		item, ok := itemBySection[form.CurrentSection]
		if !ok && req.Action == "approve" {
			if tx, terr := s.Repo.BeginTx(); terr == nil {
				defer tx.Rollback()
				note := &model.AuditNote{
					ID: uuid.New().String(), FormID: formID,
					Content: fmt.Sprintf("[批量拦截] %s段未提供对应内容，请先按段填写处置建议或复查结果", sectionLabel(form.CurrentSection)),
					Author:  userName, AuthorRole: role, CreatedAt: now,
				}
				if nerr := s.Repo.CreateAuditNote(tx, note); nerr == nil {
					_ = tx.Commit()
				}
			}
			results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: fmt.Sprintf("%s段未提供批量内容，请补正", sectionLabel(form.CurrentSection))})
			continue
		}

		advanceReq := &model.AdvanceRequest{
			Action:          req.Action,
			Comment:         "批量处理",
			AdvisorName:     strings.TrimSpace(item.AdvisorName),
			TreatmentAdvice: strings.TrimSpace(item.TreatmentAdvice),
			RecheckerName:   strings.TrimSpace(item.RecheckerName),
			RecheckResult:   strings.TrimSpace(item.RecheckResult),
			IsPassed:        item.IsPassed,
		}

		// 按段校验必填
		if req.Action == "approve" {
			switch form.CurrentSection {
			case "report":
				if advanceReq.AdvisorName == "" || advanceReq.TreatmentAdvice == "" {
					if tx, terr := s.Repo.BeginTx(); terr == nil {
						defer tx.Rollback()
						note := &model.AuditNote{
							ID: uuid.New().String(), FormID: formID,
							Content: "[批量拦截] 病虫害上报段缺少处置建议内容或农技员姓名，请补正后重新提交",
							Author:  userName, AuthorRole: role, CreatedAt: now,
						}
						if nerr := s.Repo.CreateAuditNote(tx, note); nerr == nil {
							_ = tx.Commit()
						}
					}
					results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: "缺少处置建议，请补正后再提交"})
					continue
				}
			case "treatment", "recheck":
				if advanceReq.RecheckerName == "" || advanceReq.RecheckResult == "" {
					if tx, terr := s.Repo.BeginTx(); terr == nil {
						defer tx.Rollback()
						note := &model.AuditNote{
							ID: uuid.New().String(), FormID: formID,
							Content: fmt.Sprintf("[批量拦截] %s段缺少复查结果内容或复查人姓名，请补正后重新提交", sectionLabel(form.CurrentSection)),
							Author:  userName, AuthorRole: role, CreatedAt: now,
						}
						if nerr := s.Repo.CreateAuditNote(tx, note); nerr == nil {
							_ = tx.Commit()
						}
					}
					results = append(results, model.BatchResult{FormID: formID, Success: false, Reason: fmt.Sprintf("%s段缺少复查结果，请补正", sectionLabel(form.CurrentSection))})
					continue
				}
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
