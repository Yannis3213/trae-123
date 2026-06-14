package utils

import (
	"fmt"

	"knowledge-revision/models"
)

type StatusTransition struct {
	From     models.RevisionStatus
	To       models.RevisionStatus
	Action   models.ProcessingAction
	Role     models.UserRole
	NeedEvidence bool
}

var validTransitions = []StatusTransition{
	{
		From:     models.StatusPendingDispatch,
		To:       models.StatusFeedbackPending,
		Action:   models.ActionDispatch,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: false,
	},
	{
		From:     models.StatusFeedbackPending,
		To:       models.StatusFeedbackDone,
		Action:   models.ActionFeedbackSubmit,
		Role:     models.RoleCustomerService,
		NeedEvidence: true,
	},
	{
		From:     models.StatusFeedbackDone,
		To:       models.StatusRevisionPending,
		Action:   models.ActionDispatch,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: false,
	},
	{
		From:     models.StatusRevisionPending,
		To:       models.StatusRevisionDone,
		Action:   models.ActionRevisionSubmit,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: true,
	},
	{
		From:     models.StatusRevisionDone,
		To:       models.StatusConfirmPending,
		Action:   models.ActionDispatch,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: false,
	},
	{
		From:     models.StatusConfirmPending,
		To:       models.StatusClosed,
		Action:   models.ActionConfirm,
		Role:     models.RoleServiceManager,
		NeedEvidence: false,
	},
	{
		From:     models.StatusFeedbackPending,
		To:       models.StatusReturned,
		Action:   models.ActionReturn,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: true,
	},
	{
		From:     models.StatusRevisionPending,
		To:       models.StatusReturned,
		Action:   models.ActionReturn,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: true,
	},
	{
		From:     models.StatusConfirmPending,
		To:       models.StatusReturned,
		Action:   models.ActionReturn,
		Role:     models.RoleServiceManager,
		NeedEvidence: true,
	},
	{
		From:     models.StatusReturned,
		To:       models.StatusFeedbackPending,
		Action:   models.ActionFeedbackSupplement,
		Role:     models.RoleCustomerService,
		NeedEvidence: true,
	},
	{
		From:     models.StatusReturned,
		To:       models.StatusRevisionPending,
		Action:   models.ActionRevisionSupplement,
		Role:     models.RoleQualitySupervisor,
		NeedEvidence: true,
	},
	{
		From:     models.StatusClosed,
		To:       models.StatusFeedbackPending,
		Action:   models.ActionReopen,
		Role:     models.RoleServiceManager,
		NeedEvidence: true,
	},
}

func CanTransition(from models.RevisionStatus, to models.RevisionStatus, role models.UserRole) (bool, *StatusTransition) {
	for _, t := range validTransitions {
		if t.From == from && t.To == to && t.Role == role {
			return true, &t
		}
	}
	return false, nil
}

func GetNextStatuses(current models.RevisionStatus, role models.UserRole) []models.RevisionStatus {
	var statuses []models.RevisionStatus
	for _, t := range validTransitions {
		if t.From == current && t.Role == role {
			statuses = append(statuses, t.To)
		}
	}
	return statuses
}

func GetStatusGroup(status models.RevisionStatus) string {
	switch status {
	case models.StatusPendingDispatch, models.StatusFeedbackPending,
		models.StatusRevisionPending, models.StatusConfirmPending:
		return "pending"
	case models.StatusFeedbackDone, models.StatusRevisionDone,
		models.StatusReturned, models.StatusOverdue:
		return "processing"
	case models.StatusClosed:
		return "closed"
	default:
		return "processing"
	}
}

func GetStatusName(status models.RevisionStatus) string {
	names := map[models.RevisionStatus]string{
		models.StatusPendingDispatch:  "待派发",
		models.StatusFeedbackPending:  "知识库反馈待处理",
		models.StatusFeedbackDone:     "知识库反馈完成",
		models.StatusRevisionPending:  "内容修订待处理",
		models.StatusRevisionDone:     "内容修订完成",
		models.StatusConfirmPending:   "发布确认待处理",
		models.StatusClosed:           "已关闭",
		models.StatusReturned:         "已退回",
		models.StatusOverdue:          "已逾期",
	}
	if name, ok := names[status]; ok {
		return name
	}
	return string(status)
}

func GetRoleName(role models.UserRole) string {
	names := map[models.UserRole]string{
		models.RoleCustomerService:  "客服坐席",
		models.RoleQualitySupervisor: "质检主管",
		models.RoleServiceManager:   "客服经理",
	}
	if name, ok := names[role]; ok {
		return name
	}
	return string(role)
}

func GetActionName(action models.ProcessingAction) string {
	names := map[models.ProcessingAction]string{
		models.ActionCreate:       "创建",
		models.ActionDispatch:     "派发",
		models.ActionFeedbackSubmit: "提交反馈",
		models.ActionFeedbackSupplement: "补正反馈",
		models.ActionRevisionSubmit: "提交修订",
		models.ActionRevisionSupplement: "补正修订",
		models.ActionConfirm:      "确认发布",
		models.ActionReturn:       "退回",
		models.ActionClose:        "关闭",
		models.ActionReopen:       "重新打开",
		models.ActionBatchImport:  "批量导入",
		models.ActionBatchUpdate:  "批量变更",
		models.ActionUpdateSupplement: "缺项补正",
	}
	if name, ok := names[action]; ok {
		return name
	}
	return string(action)
}

func ValidateEvidence(transition *StatusTransition, evidence string) error {
	if transition.NeedEvidence && evidence == "" {
		return fmt.Errorf("该操作需要提供证据")
	}
	return nil
}
