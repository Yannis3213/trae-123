package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

var AttachmentCategories = []fiber.Map{
	{"key": "sales_report", "label": "销售明细报表", "required": true, "node": "registration"},
	{"key": "commission_confirm", "label": "团长佣金确认单", "required": true, "node": "registration"},
	{"key": "delivery_list", "label": "配送签收清单", "required": false, "node": "registration"},
	{"key": "audit_voucher", "label": "审核通过凭证", "required": true, "node": "verification"},
	{"key": "review_voucher", "label": "复核归档凭证", "required": true, "node": "review"},
	{"key": "other", "label": "其他材料", "required": false, "node": "any"},
}

type AttachmentUploadRequest struct {
	FileName string `json:"fileName"`
	FileType string `json:"fileType"`
	FileSize int64  `json:"fileSize"`
	FileURL  string `json:"fileUrl"`
	Category string `json:"category"`
	Remark   string `json:"remark"`
	Version  int    `json:"version"`
}

func GetAttachmentCategories(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"success": true,
		"data":    AttachmentCategories,
	})
}

func GetOrderAttachments(c *fiber.Ctx) error {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var attachments []models.Attachment
	utils.DB.Where("order_id = ?", id).Order("id DESC").Find(&attachments)

	var required []string
	for _, cat := range AttachmentCategories {
		if cat["required"].(bool) && (cat["node"].(string) == "registration" || cat["node"].(string) == "any") {
			required = append(required, cat["key"].(string))
		}
	}

	uploaded := make(map[string]bool)
	for _, att := range attachments {
		uploaded[att.Category] = true
	}

	var missing []string
	for _, req := range required {
		if !uploaded[req] {
			for _, cat := range AttachmentCategories {
				if cat["key"].(string) == req {
					missing = append(missing, cat["label"].(string))
				}
			}
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"list":      attachments,
			"missing":   missing,
			"completed": len(missing) == 0,
		},
	})
}

func UploadAttachment(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	var req AttachmentUploadRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if req.FileName == "" || req.Category == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "文件名和附件类别为必填项"})
	}

	categoryValid := false
	var catNode string
	for _, cat := range AttachmentCategories {
		if cat["key"].(string) == req.Category {
			categoryValid = true
			catNode = cat["node"].(string)
			break
		}
	}
	if !categoryValid {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的附件类别"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	if order.Status == models.StatusSynced {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "已同步归档的结算单不能上传附件",
			"type":    utils.ValidateTypeStatus,
		})
	}

	if catNode != "any" && catNode != order.CurrentNode {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "当前节点不能上传此类附件（" + catNode + "类附件需在" + utils.NodeName(catNode) + "节点上传）",
			"type":    utils.ValidateTypeNode,
		})
	}

	now := time.Now()
	newVersion := order.Version + 1
	var attachment models.Attachment

	err = utils.DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.SettlementOrder{}).
			Where("id = ? AND version = ?", id, order.Version).
			Updates(map[string]interface{}{
				"version":   newVersion,
				"updated_at": now,
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return fiber.NewError(409, "版本冲突：数据已被他人修改，请刷新后重试")
		}

		attachment = models.Attachment{
			OrderID:    uint(id),
			FileName:   req.FileName,
			FileType:   req.FileType,
			FileSize:   req.FileSize,
			FileURL:    req.FileURL,
			Category:   req.Category,
			UploaderID: user.UserID,
			Uploader:   user.UserName,
		}
		if err := tx.Create(&attachment).Error; err != nil {
			return err
		}

		remark := "上传附件：" + req.FileName + " [" + req.Category + "]"
		if req.Remark != "" {
			remark += " - " + req.Remark
		}
		if err := tx.Create(&models.ProcessRecord{
			OrderID:      uint(id),
			Node:         order.CurrentNode,
			Action:       "upload_attachment",
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			OperatorID:   user.UserID,
			Operator:     user.UserName,
			OperatorRole: user.Role,
			Remark:       remark,
		}).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		if fe, ok := err.(*fiber.Error); ok {
			return c.Status(fe.Code).JSON(fiber.Map{
				"success": false,
				"message": fe.Message,
				"type":    utils.ValidateTypeVersion,
			})
		}
		return c.Status(500).JSON(fiber.Map{
			"success": false,
			"message": "上传失败：" + err.Error(),
			"type":    "transaction_error",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "附件上传成功",
		"data": fiber.Map{
			"attachment": attachment,
			"version":    newVersion,
		},
	})
}

func DeleteAttachment(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	attId, err2 := strconv.Atoi(c.Params("attId"))
	if err != nil || err2 != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	var req struct {
		Version int `json:"version"`
	}
	if c.Body() != nil && len(c.Body()) > 0 {
		if err := c.BodyParser(&req); err != nil {
			req.Version = 0
		}
	}

	var attachment models.Attachment
	if err := utils.DB.First(&attachment, attId).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "附件不存在"})
	}
	if attachment.OrderID != uint(id) {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "附件不属于该结算单"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	if order.Status == models.StatusSynced {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "已同步归档的结算单不能删除附件",
			"type":    utils.ValidateTypeStatus,
		})
	}

	now := time.Now()
	newVersion := order.Version + 1

	err = utils.DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.SettlementOrder{}).
			Where("id = ? AND version = ?", id, order.Version).
			Updates(map[string]interface{}{
				"version":   newVersion,
				"updated_at": now,
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return fiber.NewError(409, "版本冲突：数据已被他人修改，请刷新后重试")
		}

		if err := tx.Delete(&attachment).Error; err != nil {
			return err
		}

		if err := tx.Create(&models.ProcessRecord{
			OrderID:      uint(id),
			Node:         order.CurrentNode,
			Action:       "delete_attachment",
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			OperatorID:   user.UserID,
			Operator:     user.UserName,
			OperatorRole: user.Role,
			Remark:       "删除附件：" + attachment.FileName,
		}).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		if fe, ok := err.(*fiber.Error); ok {
			return c.Status(fe.Code).JSON(fiber.Map{
				"success": false,
				"message": fe.Message,
				"type":    utils.ValidateTypeVersion,
			})
		}
		return c.Status(500).JSON(fiber.Map{
			"success": false,
			"message": "删除失败：" + err.Error(),
			"type":    "transaction_error",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "附件已删除",
		"data": fiber.Map{
			"version": newVersion,
		},
	})
}

func ResolveException(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	excId, err2 := strconv.Atoi(c.Params("excId"))
	if err != nil || err2 != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	var exception models.ExceptionReason
	if err := utils.DB.First(&exception, excId).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "异常记录不存在"})
	}
	if exception.OrderID != uint(id) {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "异常不属于该结算单"})
	}
	if exception.IsResolved {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "该异常已解决，无需重复操作",
			"type":    utils.ValidateTypeStatus,
		})
	}

	var req struct {
		ResolveRemark string `json:"resolveRemark"`
		Version       int    `json:"version"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	if order.Status == models.StatusSynced {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "已同步归档的结算单不能操作异常",
			"type":    utils.ValidateTypeStatus,
		})
	}

	now := time.Now()
	newVersion := order.Version + 1

	err = utils.DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.SettlementOrder{}).
			Where("id = ? AND version = ?", id, order.Version).
			Updates(map[string]interface{}{
				"version":   newVersion,
				"updated_at": now,
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return fiber.NewError(409, "版本冲突：数据已被他人修改，请刷新后重试")
		}

		if err := tx.Model(&exception).Updates(map[string]interface{}{
			"is_resolved":  true,
			"resolved_at":  &now,
			"resolve_remark": req.ResolveRemark,
		}).Error; err != nil {
			return err
		}

		remark := "解决异常：" + exception.Reason
		if req.ResolveRemark != "" {
			remark += " - " + req.ResolveRemark
		}
		if err := tx.Create(&models.ProcessRecord{
			OrderID:      uint(id),
			Node:         order.CurrentNode,
			Action:       "resolve_exception",
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			OperatorID:   user.UserID,
			Operator:     user.UserName,
			OperatorRole: user.Role,
			Remark:       remark,
		}).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		if fe, ok := err.(*fiber.Error); ok {
			return c.Status(fe.Code).JSON(fiber.Map{
				"success": false,
				"message": fe.Message,
				"type":    utils.ValidateTypeVersion,
			})
		}
		return c.Status(500).JSON(fiber.Map{
			"success": false,
			"message": "操作失败：" + err.Error(),
			"type":    "transaction_error",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "异常已标记为解决",
		"data": fiber.Map{
			"version": newVersion,
		},
	})
}

func AddAuditNote(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	var req struct {
		NoteType string `json:"noteType"`
		Content  string `json:"content"`
		Version  int    `json:"version"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if req.Content == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "备注内容不能为空"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	if order.Status == models.StatusSynced {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "已同步归档的结算单不能添加备注",
			"type":    utils.ValidateTypeStatus,
		})
	}

	now := time.Now()
	newVersion := order.Version + 1
	var note models.AuditNote

	err = utils.DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.SettlementOrder{}).
			Where("id = ? AND version = ?", id, order.Version).
			Updates(map[string]interface{}{
				"version":   newVersion,
				"updated_at": now,
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return fiber.NewError(409, "版本冲突：数据已被他人修改，请刷新后重试")
		}

		note = models.AuditNote{
			OrderID:    uint(id),
			NoteType:   req.NoteType,
			Content:    req.Content,
			OperatorID: user.UserID,
			Operator:   user.UserName,
		}
		if err := tx.Create(&note).Error; err != nil {
			return err
		}

		if err := tx.Create(&models.ProcessRecord{
			OrderID:      uint(id),
			Node:         order.CurrentNode,
			Action:       "add_note",
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			OperatorID:   user.UserID,
			Operator:     user.UserName,
			OperatorRole: user.Role,
			Remark:       "添加备注：" + req.Content,
		}).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		if fe, ok := err.(*fiber.Error); ok {
			return c.Status(fe.Code).JSON(fiber.Map{
				"success": false,
				"message": fe.Message,
				"type":    utils.ValidateTypeVersion,
			})
		}
		return c.Status(500).JSON(fiber.Map{
			"success": false,
			"message": "添加失败：" + err.Error(),
			"type":    "transaction_error",
		})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "备注添加成功",
		"data": fiber.Map{
			"note":    note,
			"version": newVersion,
		},
	})
}
