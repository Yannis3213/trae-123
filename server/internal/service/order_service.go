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
		Total:  total,
		Page:   query.Page,
		Size:   query.PageSize,
		Orders: orders,
	}, nil
}

func (s *OrderService) GetOrderDetail(id int64) (*model.OrderDetailResponse, error) {
	order, err := s.orderRepo.GetOrderByID(id)
	if err != nil {
		return nil, err
	}
	if order == nil {
		return nil, fmt.Errorf("订单不存在")
	}

	records, err := s.orderRepo.GetOrderRecords(id)
	if err != nil {
		return nil, err
	}
	if records == nil {
		records = []model.OrderRecord{}
	}

	items, err := s.orderRepo.GetOrderItems(id)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []model.OrderItem{}
	}

	traces, err := s.orderRepo.GetOrderTraces(id)
	if err != nil {
		return nil, err
	}
	if traces == nil {
		traces = []model.OrderTrace{}
	}

	failures, err := s.orderRepo.GetFailureRecords(id)
	if err != nil {
		return nil, err
	}
	if failures == nil {
		failures = []model.FailureRecord{}
	}

	evidence, err := s.orderRepo.GetEvidenceSummaries(id)
	if err != nil {
		return nil, err
	}
	if evidence == nil {
		evidence = []model.EvidenceSummary{}
	}

	attachments, err := s.orderRepo.GetAttachments(id)
	if err != nil {
		return nil, err
	}
	if attachments == nil {
		attachments = []model.Attachment{}
	}

	return &model.OrderDetailResponse{
		Order:       *order,
		Records:     records,
		Items:       items,
		Traces:      traces,
		Failures:    failures,
		Evidence:    evidence,
		Attachments: attachments,
	}, nil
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
		RecordType:  "initial",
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

	record := &model.OrderRecord{
		OrderID:     orderID,
		RecordType:  req.Action,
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
	if _, err := s.orderRepo.CreateOrderTrace(trace); err != nil {
		return err
	}

	if req.Action == "verify_fail" || req.Action == "reject" {
		failureType := "unknown"
		if req.FailureType != "" {
			failureType = req.FailureType
		} else if req.Action == "verify_fail" {
			failureType = "audit_failure"
		} else if req.Action == "reject" {
			failureType = "rejection"
		}

		description := req.Description
		if description == "" {
			description = req.Detail
		}

		failure := &model.FailureRecord{
			OrderID:     orderID,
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
	if _, err := s.orderRepo.CreateEvidenceSummary(evidence); err != nil {
		return err
	}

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
		if order.Status != "pending_verify" {
			return fmt.Errorf("只有待审核状态的订单可以驳回")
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
		return "rejected"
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

func (s *OrderService) BatchAction(req model.BatchActionRequest, userID int64) error {
	user, err := s.userRepo.GetUserByID(userID)
	if err != nil {
		return err
	}
	if user == nil {
		return fmt.Errorf("用户不存在")
	}

	for _, orderID := range req.OrderIDs {
		actionReq := model.ActionRequest{
			Action:      req.Action,
			Detail:      req.Detail,
			Description: req.Detail,
		}
		if err := s.ActionOnOrder(orderID, actionReq, userID); err != nil {
			return fmt.Errorf("订单%d操作失败: %w", orderID, err)
		}
	}
	return nil
}

func (s *OrderService) UploadAttachment(orderID int64, fileName, filePath, fileType string, uploadedBy int64) error {
	_, err := s.orderRepo.GetOrderByID(orderID)
	if err != nil {
		return err
	}

	attachment := &model.Attachment{
		OrderID:    orderID,
		FileName:   fileName,
		FilePath:   filePath,
		FileType:   fileType,
		UploadedBy: uploadedBy,
		UploadedAt: time.Now(),
	}
	_, err = s.orderRepo.CreateAttachment(attachment)
	return err
}

func (s *OrderService) GetEvidenceSummaries(orderID int64) ([]model.EvidenceSummary, error) {
	evidence, err := s.orderRepo.GetEvidenceSummaries(orderID)
	if err != nil {
		return nil, err
	}
	if evidence == nil {
		evidence = []model.EvidenceSummary{}
	}
	return evidence, nil
}

func (s *OrderService) GetStatistics() (*model.StatisticsResponse, error) {
	totalOrders, err := s.orderRepo.GetTotalOrderCount()
	if err != nil {
		return nil, err
	}

	statusCounts, err := s.orderRepo.GetStatusCounts()
	if err != nil {
		return nil, err
	}

	totalAmount, err := s.orderRepo.GetTotalAmount()
	if err != nil {
		return nil, err
	}

	recentOrders, err := s.orderRepo.GetRecentOrders(5)
	if err != nil {
		return nil, err
	}
	if recentOrders == nil {
		recentOrders = []model.PurchaseOrder{}
	}

	return &model.StatisticsResponse{
		TotalOrders:  totalOrders,
		StatusCounts: statusCounts,
		TotalAmount:  totalAmount,
		RecentOrders: recentOrders,
	}, nil
}
