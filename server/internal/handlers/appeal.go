package handlers

import (
	"follow-up-system/internal/database"
	"net/http"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CreateAppealRequest struct {
	FollowUpID   string `json:"follow_up_id"`
	PatientName   string `json:"patient_name"`
	AppealReason  string `json:"appeal_reason"`
	Submitter     string `json:"submitter"`
	SubmitterName string `json:"submitter_name"`
}

type ProcessAppealRequest struct {
	Status            string `json:"status"`
	Handler           string `json:"handler"`
	HandlerName       string `json:"handler_name"`
	RejectReason      string `json:"reject_reason"`
	SupplementContent string `json:"supplement_content"`
	Operator          string `json:"operator"`
	OperatorName      string `json:"operator_name"`
}

func GetAppeals(c *fiber.Ctx) error {
	status := c.Query("status")
	submitter := c.Query("submitter")

	var appeals []database.Appeal
	query := database.DB.Model(&database.Appeal{})

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if submitter != "" {
		query = query.Where("submitter = ?", submitter)
	}

	result := query.Order("created_at DESC").Find(&appeals)
	if result.Error != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(appeals)
}

func GetAppealDetail(c *fiber.Ctx) error {
	id := c.Params("id")

	var appeal database.Appeal
	result := database.DB.Where("id = ?", id).First(&appeal)
	if result.Error != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{
			"error": "申诉记录不存在",
		})
	}

	var followUp database.FollowUpRecord
	database.DB.Where("id = ?", appeal.FollowUpID).First(&followUp)

	return c.JSON(fiber.Map{
		"appeal":   appeal,
		"followUp": followUp,
	})
}

func CreateAppeal(c *fiber.Ctx) error {
	var req CreateAppealRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	appeal := database.Appeal{
		ID:                uuid.New().String(),
		FollowUpID:       req.FollowUpID,
		PatientName:       req.PatientName,
		AppealReason:      req.AppealReason,
		Status:              database.AppealStatusSubmitted,
		Submitter:         req.Submitter,
		SubmitterName:     req.SubmitterName,
		Handler:           "user-director-001",
		HandlerName:       "张主任",
		ResubmitCount:     0,
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&appeal).Error; err != nil {
			return err
		}

		if err := tx.Model(&database.FollowUpRecord{}).
			Where("id = ?", req.FollowUpID).
			Update("appeal_id", appeal.ID).Error; err != nil {
			return err
		}

		auditLog := database.AuditLog{
			ID:           uuid.New().String(),
			FollowUpID:  req.FollowUpID,
			Action:       "appeal_submit",
			Operator:     req.Submitter,
			OperatorName: req.SubmitterName,
			Remark:       "提交异常申诉：" + req.AppealReason,
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&auditLog).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	return c.JSON(appeal)
}

func ProcessAppeal(c *fiber.Ctx) error {
	id := c.Params("id")
	var req ProcessAppealRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		var appeal database.Appeal
		if err := tx.Where("id = ?", id).First(&appeal).Error; err != nil {
			return err
		}

		appeal.Status = req.Status
		appeal.Handler = req.Handler
		appeal.HandlerName = req.HandlerName
		appeal.UpdatedAt = time.Now()

		if req.RejectReason != "" {
			appeal.RejectReason = req.RejectReason
		}

		if req.SupplementContent != "" {
			appeal.SupplementContent = req.SupplementContent
			appeal.ResubmitCount = appeal.ResubmitCount + 1
		}

		if err := tx.Save(&appeal).Error; err != nil {
			return err
		}

		if req.Status == database.AppealStatusApproved {
			var followUp database.FollowUpRecord
			if err := tx.Where("id = ?", appeal.FollowUpID).First(&followUp).Error; err == nil {
				oldStatus := followUp.Status
				followUp.Status = database.StatusAccepted
				followUp.CurrentHandler = "user-doctor-001"
				followUp.CurrentHandlerName = "王医生"
				followUp.RejectReason = ""
				followUp.Version = followUp.Version + 1
				followUp.UpdatedAt = time.Now()
				if err := tx.Save(&followUp).Error; err != nil {
					return err
				}

				auditLog := database.AuditLog{
					ID:           uuid.New().String(),
					FollowUpID:  appeal.FollowUpID,
					Action:       "appeal_approved",
					OldStatus:    oldStatus,
					NewStatus:    database.StatusAccepted,
					Operator:     req.Operator,
					OperatorName: req.OperatorName,
					Remark:       "申诉通过，状态已更新",
					CreatedAt:    time.Now(),
				}
				if err := tx.Create(&auditLog).Error; err != nil {
					return err
				}
			}
		} else if req.Status == database.AppealStatusRejected {
			var followUp database.FollowUpRecord
			if err := tx.Where("id = ?", appeal.FollowUpID).First(&followUp).Error; err == nil {
				auditLog := database.AuditLog{
					ID:           uuid.New().String(),
					FollowUpID:  appeal.FollowUpID,
					Action:       "appeal_rejected",
					OldStatus:    followUp.Status,
					NewStatus:    followUp.Status,
					Operator:     req.Operator,
					OperatorName: req.OperatorName,
					Remark:       "申诉被驳回：" + req.RejectReason,
					CreatedAt:    time.Now(),
				}
				if err := tx.Create(&auditLog).Error; err != nil {
					return err
				}
			}
		}

		actionLog := database.AuditLog{
			ID:           uuid.New().String(),
			FollowUpID:  appeal.FollowUpID,
			Action:       "appeal_process",
			Operator:     req.Operator,
			OperatorName: req.OperatorName,
			Remark:       "处理申诉，状态更新为：" + req.Status,
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&actionLog).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	var updatedAppeal database.Appeal
	database.DB.Where("id = ?", id).First(&updatedAppeal)

	return c.JSON(updatedAppeal)
}
