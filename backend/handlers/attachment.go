package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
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

	if order.HandlerID != user.UserID && order.RegistrarID != user.UserID {
		return c.Status(403).JSON(fiber.Map{
			"success": false,
			"message": "无权操作此结算单，非当前处理人或登记人",
		})
	}

	var req AttachmentUploadRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if req.FileName == "" || req.Category == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "文件名和附件类别为必填项"})
	}

	categoryValid := false
	for _, cat := range AttachmentCategories {
		if cat["key"].(string) == req.Category {
			categoryValid = true
			break
		}
	}
	if !categoryValid {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的附件类别"})
	}

	attachment := models.Attachment{
		OrderID:    uint(id),
		FileName:   req.FileName,
		FileType:   req.FileType,
		FileSize:   req.FileSize,
		FileURL:    req.FileURL,
		Category:   req.Category,
		UploaderID: user.UserID,
		Uploader:   user.UserName,
	}

	tx := utils.DB.Begin()
	if err := tx.Create(&attachment).Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "上传失败"})
	}

	record := models.ProcessRecord{
		OrderID:      uint(id),
		Node:         order.CurrentNode,
		Action:       "upload_attachment",
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark: "上传附件：" + req.FileName + " [" + req.Category + "]" + (func() string {
			if req.Remark != "" {
				return " - " + req.Remark
			}
			return ""
		}()),
	}
	tx.Create(&record)

	tx.Model(&order).Updates(map[string]interface{}{
		"version": order.Version + 1,
	})

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "附件上传成功",
		"data":    attachment,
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

	if order.HandlerID != user.UserID && order.RegistrarID != user.UserID {
		return c.Status(403).JSON(fiber.Map{
			"success": false,
			"message": "无权操作此结算单",
		})
	}

	var attachment models.Attachment
	if err := utils.DB.First(&attachment, attId).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "附件不存在"})
	}

	if attachment.OrderID != uint(id) {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "附件不属于该结算单"})
	}

	tx := utils.DB.Begin()
	tx.Delete(&attachment)

	record := models.ProcessRecord{
		OrderID:      uint(id),
		Node:         order.CurrentNode,
		Action:       "delete_attachment",
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       "删除附件：" + attachment.FileName,
	}
	tx.Create(&record)

	tx.Model(&order).Updates(map[string]interface{}{
		"version": order.Version + 1,
	})

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "附件已删除",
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

	if order.HandlerID != user.UserID && order.RegistrarID != user.UserID {
		return c.Status(403).JSON(fiber.Map{
			"success": false,
			"message": "无权操作此结算单",
		})
	}

	var exception models.ExceptionReason
	if err := utils.DB.First(&exception, excId).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "异常记录不存在"})
	}

	if exception.OrderID != uint(id) {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "异常不属于该结算单"})
	}

	var req struct {
		ResolveRemark string `json:"resolveRemark"`
		Version       int    `json:"version"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if order.Version != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"success": false,
			"message": "版本冲突，数据已被他人修改",
		})
	}

	now := time.Now()
	tx := utils.DB.Begin()

	tx.Model(&exception).Updates(map[string]interface{}{
		"is_resolved": true,
		"resolved_at": &now,
	})

	record := models.ProcessRecord{
		OrderID:      uint(id),
		Node:         order.CurrentNode,
		Action:       "resolve_exception",
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark: "解决异常：" + exception.Reason + (func() string {
			if req.ResolveRemark != "" {
				return " - " + req.ResolveRemark
			}
			return ""
		}()),
	}
	tx.Create(&record)

	tx.Model(&order).Updates(map[string]interface{}{
		"version": order.Version + 1,
	})

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "异常已标记为解决",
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

	if order.Version != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"success": false,
			"message": "版本冲突",
		})
	}

	tx := utils.DB.Begin()

	note := models.AuditNote{
		OrderID:    uint(id),
		NoteType:   req.NoteType,
		Content:    req.Content,
		OperatorID: user.UserID,
		Operator:   user.UserName,
	}
	tx.Create(&note)

	record := models.ProcessRecord{
		OrderID:      uint(id),
		Node:         order.CurrentNode,
		Action:       "add_note",
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       "添加备注：" + req.Content,
	}
	tx.Create(&record)

	tx.Model(&order).Updates(map[string]interface{}{
		"version": order.Version + 1,
	})

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "备注添加成功",
		"data":    note,
	})
}
