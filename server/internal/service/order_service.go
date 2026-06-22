package service

import (
	"fmt"
	"time"

	"fresh-purchase-server/internal/model"
	"fresh-purchase-server/internal/repository"
)

type OrderService struct {
	orderRepo *repository.OrderRepo
	userRepo  *repository.UserRepo
}

func NewOrderService(orderRepo *repository.OrderRepo, userRepo *repository.UserRepo) *OrderService {
	return &OrderService{orderRepo: orderRepo, userRepo: userRepo}
}

func (s *OrderService) ListOrders(query model.OrderListQuery, userID int64, role string) (*model.OrderListResponse, error) {
	var orders []model.PurchaseOrder
	var total int64
	var err error

	switch role {
	case "purchaser":
		orders, total, err = s.orderRepo.ListOrdersByCreator(userID, query)
	case "store_manager":
		orders, total, err = s.orderRepo.ListOrdersByCreator(userID, query)
	case "area_supervisor":
		orders, total, err = s.orderRepo.ListOrders(query)
		if err == nil && orders != nil {
			var filtered []model.PurchaseOrder
			allowedStatuses := map[string]bool{
				"pending_verify": true,
				"verify_failed":  true,
				"verify_passed":  true,
			}
			for _, o := range orders {
				if allowedStatuses[o.Status] {
					creator, _ := s.userRepo.GetUserByID(o.CreatedBy)
					if creator != nil && (creator.Role == "purchaser" || creator.Role == "store_manager") {
						filtered = append(filtered, o)
					}
				}
			}
			orders = filtered
			total = int64(len(orders))
		}
	default:
		orders, total, err = s.orderRepo.ListOrders(query)
	}

	if err != nil {
		return nil, err
	}

	if orders == nil {
		orders = []model.PurchaseOrder{}
	}

	return &model.OrderListResponse{
		Total: total,
		Page:  query.Page,
		Size:  query.PageSize,
		Items: orders,
	}, nil
}

func (s *OrderService) GetOrderDetail(id int64, userID int64, role string) (*model.OrderDetailResponse, error) {
	detail, err := s.orderRepo.GetOrderDetail(id)
	if err != nil {
		return nil, err
	}
	if detail == nil {
		return nil, fmt.Errorf("订单不存在")
	}

	if err := s.checkOrderVisibility(&detail.Order, userID, role); err != nil {
		return nil, err
	}

	return detail, nil
}

func (s *OrderService) checkOrderVisibility(order *model.PurchaseOrder, userID int64, role string) error {
	switch role {
	case "purchaser", "store_manager":
		if order.CreatedBy != userID {
			return fmt.Errorf("无权限查看此订单")
		}
	case "area_supervisor":
		allowedStatuses := map[string]bool{
			"pending_verify": true,
			"verify_failed":  true,
			"verify_passed":  true,
		}
		if !allowedStatuses[order.Status] {
			return fmt.Errorf("无权限查看此订单")
		}
		creator, err := s.userRepo.GetUserByID(order.CreatedBy)
		if err != nil || creator == nil {
			return fmt.Errorf("无权限查看此订单")
		}
		if creator.Role != "purchaser" && creator.Role != "store_manager" {
			return fmt.Errorf("无权限查看此订单")
		}
	}
	return nil
}

func (s *OrderService) CreateOrder(req model.CreateOrderRequest, userID int64) (*model.PurchaseOrder, error) {
	user, err := s.userRepo.GetUserByID(userID)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, fmt.Errorf("用户不存在")
	}
	if user.Role != "registrar" {
		return nil, fmt.Errorf("只有登记员可以创建采购单")
	}

	now := time.Now()
	orderNo, err := s.generateOrderNo(now)
	if err != nil {
		return nil, err
	}

	var totalAmount float64
	for _, item := range req.Items {
		totalAmount += item.Quantity * item.UnitPrice
	}

	order := &model.PurchaseOrder{
		OrderNo:      orderNo,
		SupplierName: req.SupplierName,
		Amount:       totalAmount,
		Status:       "pending_verify",
		CreatedBy:    userID,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	orderID, err := s.orderRepo.CreateOrder(order)
	if err != nil {
		return nil, err
	}
	order.ID = orderID

	record := &model.OrderRecord{
		OrderID:     orderID,
		RecordType:  "original",
		Source:      "registrar",
		SubmittedBy: userID,
		SubmittedAt: now,
		Content:     fmt.Sprintf("提交生鲜采购单，供应商：%s", req.SupplierName),
	}
	recordID, err := s.orderRepo.CreateOrderRecord(record)
	if err != nil {
		return nil, err
	}

	for _, item := range req.Items {
		orderItem := &model.OrderItem{
			OrderID:     orderID,
			RecordID:    recordID,
			ProductName: item.ProductName,
			Quantity:    item.Quantity,
			Unit:        item.Unit,
			UnitPrice:   item.UnitPrice,
		}
		if _, err := s.orderRepo.CreateOrderItem(orderItem); err != nil {
			return nil, err
		}
	}

	trace := &model.OrderTrace{
		OrderID:      orderID,
		Action:       "create",
		OperatorID:   userID,
		OperatorName: user.DisplayName,
		OperatorRole: user.Role,
		OperatedAt:   now,
		Detail:       fmt.Sprintf("创建采购单%s", orderNo),
	}
	if _, err := s.orderRepo.CreateOrderTrace(trace); err != nil {
		return nil, err
	}

	return order, nil
}

func (s *OrderService) generateOrderNo(now time.Time) (string, error) {
	prefix := fmt.Sprintf("XS%s", now.Format("20060102"))
	count, err := s.orderRepo.GetOrderCountByDatePrefix(prefix)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%04d", prefix, count+1), nil
}

func (s *OrderService) ActionOnOrder(orderID int64, req model.ActionRequest, userID int64) error {
	order, err := s.orderRepo.GetOrderByID(orderID)
	if err != nil {
		return err
	}
	if order == nil {
		return fmt.Errorf("订单不存在")
	}

	if order.IsDemo {
		return fmt.Errorf("演示数据只读，不允许操作")
	}

	user, err := s.userRepo.GetUserByID(userID)
	if err != nil {
		return err
	}
	if user == nil {
		return fmt.Errorf("用户不存在")
	}

	if err := s.validateAction(order, req.Action, user); err != nil {
		return err
	}

	now := time.Now()

	newStatus := s.getActionNewStatus(req.Action)
	if newStatus != "" {
		if err := s.orderRepo.UpdateOrderStatus(orderID, newStatus); err != nil {
			return err
		}
	}

	recordType := req.Action
	if req.Action == "correct" {
		recordType = "supplementary"
	}

	record := &model.OrderRecord{
		OrderID:     orderID,
		RecordType:  recordType,
		Source:      user.Role,
		SubmittedBy: userID,
		SubmittedAt: now,
		Content:     s.getRecordContent(req),
	}
	recordID, err := s.orderRepo.CreateOrderRecord(record)
	if err != nil {
		return err
	}

	if req.Action == "correct" && len(req.Items) > 0 {
		var totalAmount float64
		for _, item := range req.Items {
			totalAmount += item.Quantity * item.UnitPrice
			orderItem := &model.OrderItem{
				OrderID:     orderID,
				RecordID:    recordID,
				ProductName: item.ProductName,
				Quantity:    item.Quantity,
				Unit:        item.Unit,
				UnitPrice:   item.UnitPrice,
			}
			if _, err := s.orderRepo.CreateOrderItem(orderItem); err != nil {
				return err
			}
		}
		if err := s.orderRepo.UpdateOrderAmount(orderID, totalAmount); err != nil {
			return err
		}
	}

	trace := &model.OrderTrace{
		OrderID:      orderID,
		Action:       req.Action,
		OperatorID:   userID,
		OperatorName: user.DisplayName,
		OperatorRole: user.Role,
		OperatedAt:   now,
		Detail:       s.getTraceDetail(req),
	}
	traceID, err := s.orderRepo.CreateOrderTrace(trace)
	if err != nil {
		return err
	}

	if req.Action == "verify_fail" || req.Action == "reject" {
		failureType := "unknown"
		if req.FailureType != "" {
			failureType = req.FailureType
		} else if req.Action == "verify_fail" {
			failureType = "missing_material"
		} else if req.Action == "reject" {
			failureType = "returned"
		}

		description := req.Description
		if description == "" {
			description = req.Detail
		}

		failure := &model.FailureRecord{
			OrderID:     orderID,
			TraceID:     traceID,
			FailureType: failureType,
			Description: description,
			OccurredAt:  now,
			Resolved:    false,
		}
		if _, err := s.orderRepo.CreateFailureRecord(failure); err != nil {
			return err
		}
	}

	evidenceType := req.Action
	summary := s.getEvidenceSummary(req)
	evidence := &model.EvidenceSummary{
		OrderID:      orderID,
		EvidenceType: evidenceType,
		Summary:      summary,
		CreatedBy:    userID,
		CreatedAt:    now,
	}
	evidenceID, err := s.orderRepo.CreateEvidenceSummary(evidence)
	if err != nil {
		return err
	}
	_ = evidenceID

	return nil
}

func (s *OrderService) validateAction(order *model.PurchaseOrder, action string, user *model.User) error {
	switch action {
	case "verify_pass", "verify_fail":
		if user.Role != "audit_supervisor" {
			return fmt.Errorf("只有审核主管可以审核订单")
		}
		if order.Status != "pending_verify" {
			return fmt.Errorf("只有待审核状态的订单可以审核")
		}
	case "review":
		if user.Role != "review_manager" {
			return fmt.Errorf("只有复核主管可以复核订单")
		}
		if order.Status != "verify_passed" {
			return fmt.Errorf("只有审核通过的订单可以复核")
		}
	case "archive":
		if user.Role != "review_manager" {
			return fmt.Errorf("只有复核主管可以归档订单")
		}
		if order.Status != "reviewed" {
			return fmt.Errorf("只有已复核的订单可以归档")
		}
	case "reject":
		if user.Role != "audit_supervisor" {
			return fmt.Errorf("只有审核主管可以驳回订单")
		}
		if order.Status != "pending_verify" && order.Status != "verify_failed" {
			return fmt.Errorf("只有待审核或核验失败状态的订单可以驳回")
		}
	case "correct":
		if user.Role != "registrar" {
			return fmt.Errorf("只有登记员可以纠正订单")
		}
		if order.Status != "verify_failed" {
			return fmt.Errorf("只有审核不通过的订单可以纠正")
		}
		if order.CreatedBy != user.ID {
			return fmt.Errorf("只能纠正自己创建的订单")
		}
	default:
		return fmt.Errorf("不支持的操作: %s", action)
	}
	return nil
}

func (s *OrderService) getActionNewStatus(action string) string {
	switch action {
	case "verify_pass":
		return "verify_passed"
	case "verify_fail":
		return "verify_failed"
	case "review":
		return "reviewed"
	case "archive":
		return "archived"
	case "reject":
		return "verify_failed"
	case "correct":
		return "pending_verify"
	default:
		return ""
	}
}

func (s *OrderService) getRecordContent(req model.ActionRequest) string {
	switch req.Action {
	case "verify_pass":
		return "审核通过"
	case "verify_fail":
		if req.Description != "" {
			return fmt.Sprintf("审核不通过: %s", req.Description)
		}
		return "审核不通过"
	case "review":
		return "复核查验通过"
	case "archive":
		return "归档完成"
	case "reject":
		if req.Description != "" {
			return fmt.Sprintf("驳回: %s", req.Description)
		}
		return "订单被驳回"
	case "correct":
		return "提交纠正后的采购单"
	default:
		return req.Detail
	}
}

func (s *OrderService) getTraceDetail(req model.ActionRequest) string {
	switch req.Action {
	case "verify_pass":
		return "审核通过"
	case "verify_fail":
		if req.Description != "" {
			return fmt.Sprintf("审核不通过: %s", req.Description)
		}
		return "审核不通过"
	case "review":
		return "复核查验"
	case "archive":
		return "归档"
	case "reject":
		if req.Description != "" {
			return fmt.Sprintf("驳回: %s", req.Description)
		}
		return "驳回"
	case "correct":
		return "纠正采购单并重新提交"
	default:
		return req.Detail
	}
}

func (s *OrderService) getEvidenceSummary(req model.ActionRequest) string {
	switch req.Action {
	case "verify_pass":
		return "审核通过，资料齐全合规"
	case "verify_fail":
		if req.Description != "" {
			return req.Description
		}
		return "审核不通过"
	case "review":
		return "复核查验通过，质量达标"
	case "archive":
		return "采购流程完整，归档保存"
	case "reject":
		if req.Description != "" {
			return req.Description
		}
		return "订单被驳回"
	case "correct":
		return "纠正后重新提交审核"
	default:
		return req.Detail
	}
}

func (s *OrderService) BatchAction(orderIDs []int64, action string, reason string, failureType string, userID int64) error {
	user, err := s.userRepo.GetUserByID(userID)
	if err != nil {
		return err
	}
	if user == nil {
		return fmt.Errorf("用户不存在")
	}

	var allowedStatuses map[string]bool
	switch action {
	case "verify_pass", "verify_fail":
		allowedStatuses = map[string]bool{"pending_verify": true}
	case "archive":
		allowedStatuses = map[string]bool{"reviewed": true}
	default:
		return fmt.Errorf("不支持的批量操作: %s", action)
	}

	for _, orderID := range orderIDs {
		order, err := s.orderRepo.GetOrderByID(orderID)
		if err != nil {
			return err
		}
		if order == nil {
			return fmt.Errorf("订单%d不存在", orderID)
		}
		if order.IsDemo {
			return fmt.Errorf("演示数据只读，不允许操作")
		}
		if !allowedStatuses[order.Status] {
			return fmt.Errorf("订单%d状态不符合要求，当前状态: %s", orderID, order.Status)
		}
	}

	for _, orderID := range orderIDs {
		actionReq := model.ActionRequest{
			Action:      action,
			Detail:      reason,
			Description: reason,
			FailureType: failureType,
		}
		if err := s.ActionOnOrder(orderID, actionReq, userID); err != nil {
			return fmt.Errorf("订单%d操作失败: %w", orderID, err)
		}
	}
	return nil
}

func (s *OrderService) UploadAttachment(orderID int64, evidenceID int64, fileName, filePath, fileType string, uploadedBy int64) error {
	_, err := s.orderRepo.GetOrderByID(orderID)
	if err != nil {
		return err
	}

	attachment := &model.Attachment{
		OrderID:    orderID,
		EvidenceID: evidenceID,
		FileName:   fileName,
		FilePath:   filePath,
		FileType:   fileType,
		UploadedBy: uploadedBy,
		UploadedAt: time.Now(),
	}
	_, err = s.orderRepo.CreateAttachment(attachment)
	return err
}

func (s *OrderService) GetEvidenceSummaries(orderID int64, userID int64, role string) ([]model.EvidenceSummary, error) {
	order, err := s.orderRepo.GetOrderByID(orderID)
	if err != nil {
		return nil, err
	}
	if order == nil {
		return nil, fmt.Errorf("订单不存在")
	}

	if err := s.checkOrderVisibility(order, userID, role); err != nil {
		return nil, err
	}

	evidence, err := s.orderRepo.GetEvidenceSummariesWithAttachments(orderID)
	if err != nil {
		return nil, err
	}
	if evidence == nil {
		evidence = []model.EvidenceSummary{}
	}
	return evidence, nil
}

func (s *OrderService) GetAttachments(orderID int64, userID int64, role string) ([]model.Attachment, error) {
	order, err := s.orderRepo.GetOrderByID(orderID)
	if err != nil {
		return nil, err
	}
	if order == nil {
		return nil, fmt.Errorf("订单不存在")
	}

	if err := s.checkOrderVisibility(order, userID, role); err != nil {
		return nil, err
	}

	attachments, err := s.orderRepo.GetAttachments(orderID)
	if err != nil {
		return nil, err
	}
	if attachments == nil {
		attachments = []model.Attachment{}
	}
	return attachments, nil
}

func (s *OrderService) GetDemoExamples() ([]model.DemoExampleResponse, error) {
	examples, err := s.orderRepo.ListDemoOrders()
	if err != nil {
		return nil, err
	}
	if examples == nil {
		examples = []model.DemoExampleResponse{}
	}
	return examples, nil
}

func (s *OrderService) GetStatistics() (*model.StatisticsResponse, error) {
	statusCounts, err := s.orderRepo.GetStatusCounts()
	if err != nil {
		return nil, err
	}

	totalAmount, err := s.orderRepo.GetTotalAmount()
	if err != nil {
		return nil, err
	}

	verifyFailedTotal := statusCounts["verify_failed"] + statusCounts["rejected"]
	total := statusCounts["pending_verify"] + verifyFailedTotal + statusCounts["verify_passed"] + statusCounts["reviewed"] + statusCounts["archived"]

	failureRate := 0.0
	if total > 0 {
		failureRate = float64(verifyFailedTotal) / float64(total)
	}

	return &model.StatisticsResponse{
		Total:         total,
		PendingVerify: statusCounts["pending_verify"],
		VerifyFailed:  verifyFailedTotal,
		VerifyPassed:  statusCounts["verify_passed"],
		Reviewed:      statusCounts["reviewed"],
		Archived:      statusCounts["archived"],
		FailureRate:   failureRate,
		StatusCounts:  statusCounts,
		TotalAmount:   totalAmount,
	}, nil
}
