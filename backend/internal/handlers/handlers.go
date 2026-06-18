package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"central-kitchen-delivery/internal/database"
	"central-kitchen-delivery/internal/middleware"
	"central-kitchen-delivery/internal/models"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

func jsonResponse(w http.ResponseWriter, data interface{}, status int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

func errorResponse(w http.ResponseWriter, message string, status int) {
	jsonResponse(w, map[string]string{"error": message}, status)
}

func Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	user, err := database.GetUserByUsername(req.Username)
	if err != nil {
		errorResponse(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
		errorResponse(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}

	token := middleware.GenerateToken(user)
	jsonResponse(w, models.LoginResponse{Token: token, User: user}, http.StatusOK)
}

func GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	jsonResponse(w, user, http.StatusOK)
}

func GetUsers(w http.ResponseWriter, r *http.Request) {
	users, err := database.GetAllUsers()
	if err != nil {
		errorResponse(w, "获取用户列表失败", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, users, http.StatusOK)
}

func GetDeliveryOrders(w http.ResponseWriter, r *http.Request) {
	status := r.URL.Query().Get("status")
	priority := r.URL.Query().Get("priority")
	handler := r.URL.Query().Get("handler")

	orders, err := database.GetDeliveryOrders(status, priority, handler)
	if err != nil {
		errorResponse(w, "获取配送出库单列表失败", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, orders, http.StatusOK)
}

func GetDeliveryOrder(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	order, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	attachments, _ := database.GetAttachments(id)
	trails, _ := database.GetAuditTrails(id)

	jsonResponse(w, map[string]interface{}{
		"order":       order,
		"attachments": attachments,
		"auditTrails": trails,
	}, http.StatusOK)
}

func UpdateDeliveryOrder(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := middleware.GetUserFromContext(r.Context())

	existing, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	if existing.Status == models.StatusCompleted {
		errorResponse(w, "已完成的单据不允许修改", http.StatusBadRequest)
		return
	}

	var req models.DeliveryOrderUpdate
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	if user.Role == models.RoleSchedulerClerk && existing.Status == models.StatusFailed {
		errorResponse(w, "排产文员不能跳过处理环节，请先处理核验失败的问题", http.StatusForbidden)
		return
	}

	if req.ResponsiblePerson != "" {
		existing.ResponsiblePerson = req.ResponsiblePerson
	}
	if req.Priority != "" {
		existing.Priority = req.Priority
	}
	if req.Deadline != "" {
		if t, err := time.Parse(time.RFC3339, req.Deadline); err == nil {
			existing.Deadline = t
		}
	}
	if req.CurrentHandler != "" {
		existing.CurrentHandler = req.CurrentHandler
	}
	if req.ExceptionTags != nil {
		existing.ExceptionTags = req.ExceptionTags
	}
	if req.LoadingDetail != "" {
		existing.LoadingDetail = req.LoadingDetail
	}
	if req.SignDetail != "" {
		existing.SignDetail = req.SignDetail
	}
	if req.DifferenceNote != "" {
		existing.DifferenceNote = req.DifferenceNote
	}
	existing.Version++

	if err := database.UpdateDeliveryOrder(existing); err != nil {
		errorResponse(w, "更新失败", http.StatusInternalServerError)
		return
	}

	database.CreateAuditTrail(&models.AuditTrail{
		DeliveryID:   existing.ID,
		Action:       "更新信息",
		OldStatus:    string(existing.Status),
		NewStatus:    string(existing.Status),
		OperatorID:   user.ID,
		OperatorName: user.RealName,
		OperatorRole: user.Role,
		Remark:       "更新配送出库单基础信息",
	})

	jsonResponse(w, existing, http.StatusOK)
}

func canTransition(user *models.User, currentStatus, targetStatus models.DeliveryStatus) (bool, string) {
	switch targetStatus {
	case models.StatusFailed:
		if user.Role == models.RoleQualitySupervisor || user.Role == models.RoleProductionManager {
			return true, ""
		}
		return false, "只有品控主管或生产经理可以标记核验失败"

	case models.StatusCompleted:
		if user.Role != models.RoleProductionManager {
			return false, "品控主管不能替生产经理归档，只有生产经理可以完成归档"
		}
		if currentStatus != models.StatusPending {
			return false, "只能从待核验状态完成归档"
		}
		return true, ""

	case models.StatusPending:
		if currentStatus == models.StatusCompleted {
			return false, "已完成的单据不能回退"
		}
		return true, ""
	}
	return false, "无效的目标状态"
}

func TransitionStatus(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := middleware.GetUserFromContext(r.Context())

	var req models.StateTransitionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	existing, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	if existing.Status == models.StatusCompleted {
		errorResponse(w, "已完成的单据不允许状态变更", http.StatusBadRequest)
		return
	}

	ok, reason := canTransition(user, existing.Status, req.TargetStatus)
	if !ok {
		errorResponse(w, reason, http.StatusForbidden)
		return
	}

	oldStatus := existing.Status
	existing.Status = req.TargetStatus

	if req.Result != "" {
		existing.Result = req.Result
	}
	if req.ReturnReason != "" {
		existing.ReturnReason = req.ReturnReason
	}
	if req.AuditRemark != "" {
		existing.AuditRemark = req.AuditRemark
	}

	if req.TargetStatus == models.StatusCompleted {
		existing.CurrentHandler = ""
	} else if req.TargetStatus == models.StatusFailed {
		prodManager, _ := database.GetUserByUsername("prodmanager")
		if prodManager != nil {
			existing.CurrentHandler = prodManager.RealName
		}
	}

	existing.Version++

	if err := database.UpdateDeliveryOrder(existing); err != nil {
		errorResponse(w, "状态更新失败", http.StatusInternalServerError)
		return
	}

	remark := req.Remark
	if remark == "" {
		remark = req.AuditRemark
	}
	database.CreateAuditTrail(&models.AuditTrail{
		DeliveryID:   existing.ID,
		Action:       "状态变更",
		OldStatus:    string(oldStatus),
		NewStatus:    string(req.TargetStatus),
		OperatorID:   user.ID,
		OperatorName: user.RealName,
		OperatorRole: user.Role,
		Remark:       remark,
	})

	jsonResponse(w, existing, http.StatusOK)
}

func BatchProcess(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())

	var req struct {
		Items        []models.BatchProcessItem    `json:"items"`
		TargetStatus models.DeliveryStatus        `json:"targetStatus"`
		Remark       string                       `json:"remark"`
		Result       string                       `json:"result"`
		ReturnReason string                       `json:"returnReason"`
		AuditRemark  string                       `json:"auditRemark"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	results := []models.BatchProcessResult{}
	for _, item := range req.Items {
		order, err := database.GetDeliveryOrderByID(item.DeliveryID)
		res := models.BatchProcessResult{
			DeliveryID: item.DeliveryID,
			Success:    false,
		}
		if err != nil {
			res.OrderNo = item.DeliveryID
			res.FailureType = models.FailureMissingEvidence
			res.ErrorMessage = "单据不存在"
			results = append(results, res)
			continue
		}
		res.OrderNo = order.OrderNo

		if order.Version != item.Version {
			res.FailureType = models.FailureOldVersion
			res.ErrorMessage = fmt.Sprintf("版本冲突：当前版本%d，您操作的版本%d", order.Version, item.Version)
			results = append(results, res)
			continue
		}

		if order.Status == models.StatusCompleted {
			res.FailureType = models.FailureStatusConflict
			res.ErrorMessage = "单据已完成，不允许操作"
			results = append(results, res)
			continue
		}

		ok, reason := canTransition(user, order.Status, req.TargetStatus)
		if !ok {
			res.FailureType = models.FailureUnauthorized
			res.ErrorMessage = reason
			results = append(results, res)
			continue
		}

		if req.TargetStatus == models.StatusCompleted {
			attachments, _ := database.GetAttachments(order.ID)
			if len(attachments) == 0 && order.SignDetail == "" {
				res.FailureType = models.FailureMissingEvidence
				res.ErrorMessage = "缺少签收凭证和附件，无法完成归档"
				results = append(results, res)
				continue
			}
		}

		oldStatus := order.Status
		order.Status = req.TargetStatus
		if req.Result != "" {
			order.Result = req.Result
		}
		if req.ReturnReason != "" {
			order.ReturnReason = req.ReturnReason
		}
		if req.AuditRemark != "" {
			order.AuditRemark = req.AuditRemark
		}
		if req.TargetStatus == models.StatusCompleted {
			order.CurrentHandler = ""
		} else if req.TargetStatus == models.StatusFailed {
			prodManager, _ := database.GetUserByUsername("prodmanager")
			if prodManager != nil {
				order.CurrentHandler = prodManager.RealName
			}
		} else if req.TargetStatus == models.StatusPending {
			order.CurrentHandler = order.ResponsiblePerson
		}
		order.Version++

		if err := database.UpdateDeliveryOrder(order); err != nil {
			res.FailureType = models.FailureStatusConflict
			res.ErrorMessage = "更新失败：" + err.Error()
			results = append(results, res)
			continue
		}

		remark := req.Remark
		if remark == "" {
			remark = req.AuditRemark
		}
		database.CreateAuditTrail(&models.AuditTrail{
			DeliveryID:   order.ID,
			Action:       "批量状态变更",
			OldStatus:    string(oldStatus),
			NewStatus:    string(req.TargetStatus),
			OperatorID:   user.ID,
			OperatorName: user.RealName,
			OperatorRole: user.Role,
			Remark:       remark,
		})

		res.Success = true
		results = append(results, res)
	}

	jsonResponse(w, map[string]interface{}{
		"results": results,
		"total":   len(results),
		"success": countSuccess(results),
		"failed":  countFailed(results),
	}, http.StatusOK)
}

func countSuccess(results []models.BatchProcessResult) int {
	c := 0
	for _, r := range results {
		if r.Success {
			c++
		}
	}
	return c
}

func countFailed(results []models.BatchProcessResult) int {
	return len(results) - countSuccess(results)
}

type ImportRow struct {
	OrderNo           string  `json:"orderNo"`
	StoreName         string  `json:"storeName"`
	DeliveryDate      string  `json:"deliveryDate"`
	TotalAmount       float64 `json:"totalAmount"`
	ResponsiblePerson string  `json:"responsiblePerson"`
	Priority          string  `json:"priority"`
	Deadline          string  `json:"deadline"`
	CurrentHandler    string  `json:"currentHandler"`
	LoadingDetail     string  `json:"loadingDetail"`
	SignDetail        string  `json:"signDetail"`
	DifferenceNote    string  `json:"differenceNote"`
	AuditRemark       string  `json:"auditRemark"`
}

func BatchImport(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())

	var req struct {
		FileName string      `json:"fileName"`
		Rows     []ImportRow `json:"rows"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	batchNo := fmt.Sprintf("BATCH%s", time.Now().Format("20060102150405"))
	details := []models.ImportDetail{}
	successCount := 0
	failureCount := 0

	for idx, row := range req.Rows {
		rawRowJSON, _ := json.Marshal(row)
		detail := models.ImportDetail{
			OrderNo:    row.OrderNo,
			RowIndex:   idx + 1,
			RawRowData: string(rawRowJSON),
		}

		if strings.TrimSpace(row.OrderNo) == "" || strings.TrimSpace(row.StoreName) == "" {
			detail.Success = false
			detail.ResultType = models.ImportNew
			detail.ErrorMessage = "订单号或门店名称不能为空"
			failureCount++
			details = append(details, detail)
			continue
		}

		existing, _ := database.GetDeliveryOrderByOrderNo(row.OrderNo)

		if existing != nil {
			if existing.Status == models.StatusCompleted {
				detail.Success = false
				detail.ResultType = models.ImportConflict
				detail.ErrorMessage = "订单号与已归档单据冲突，状态为核验完成不允许覆盖"
				detail.DeliveryID = existing.ID
				failureCount++
				details = append(details, detail)
				continue
			}

			existing.StoreName = row.StoreName
			if row.TotalAmount > 0 {
				existing.TotalAmount = row.TotalAmount
			}
			if row.ResponsiblePerson != "" {
				existing.ResponsiblePerson = row.ResponsiblePerson
			}
			if row.Priority != "" {
				existing.Priority = models.Priority(row.Priority)
			}
			if row.CurrentHandler != "" {
				existing.CurrentHandler = row.CurrentHandler
			}
			if row.LoadingDetail != "" {
				existing.LoadingDetail = row.LoadingDetail
			}
			if row.SignDetail != "" {
				existing.SignDetail = row.SignDetail
			}
			if row.DifferenceNote != "" {
				existing.DifferenceNote = row.DifferenceNote
			}
			if row.AuditRemark != "" {
				existing.AuditRemark = row.AuditRemark
			}
			if t, err := time.Parse("2006-01-02", row.DeliveryDate); err == nil {
				existing.DeliveryDate = t
			}
			if t, err := time.Parse("2006-01-02", row.Deadline); err == nil {
				existing.Deadline = t
			}
			existing.Version++

			if err := database.UpdateDeliveryOrder(existing); err != nil {
				detail.Success = false
				detail.ResultType = models.ImportOverwrite
				detail.ErrorMessage = "更新失败：" + err.Error()
				detail.DeliveryID = existing.ID
				failureCount++
			} else {
				detail.Success = true
				detail.ResultType = models.ImportOverwrite
				detail.DeliveryID = existing.ID
				successCount++

				database.CreateAuditTrail(&models.AuditTrail{
					DeliveryID:   existing.ID,
					Action:       "批量导入覆盖",
					OldStatus:    string(existing.Status),
					NewStatus:    string(existing.Status),
					OperatorID:   user.ID,
					OperatorName: user.RealName,
					OperatorRole: user.Role,
					Remark:       fmt.Sprintf("批次%s：批量导入覆盖更新", batchNo),
				})
			}
			details = append(details, detail)
			continue
		}

		newOrder := &models.DeliveryOrder{
			OrderNo:           row.OrderNo,
			StoreName:         row.StoreName,
			TotalAmount:       row.TotalAmount,
			Status:            models.StatusPending,
			ResponsiblePerson: row.ResponsiblePerson,
			Priority:          models.PriorityMedium,
			CurrentHandler:    row.CurrentHandler,
			LoadingDetail:     row.LoadingDetail,
			SignDetail:        row.SignDetail,
			DifferenceNote:    row.DifferenceNote,
			AuditRemark:       row.AuditRemark,
			ExceptionTags:     []string{},
		}
		if row.Priority != "" {
			newOrder.Priority = models.Priority(row.Priority)
		}
		if t, err := time.Parse("2006-01-02", row.DeliveryDate); err == nil {
			newOrder.DeliveryDate = t
		} else {
			newOrder.DeliveryDate = time.Now()
		}
		if t, err := time.Parse("2006-01-02", row.Deadline); err == nil {
			newOrder.Deadline = t
		} else {
			newOrder.Deadline = time.Now().AddDate(0, 0, 3)
		}
		if newOrder.ResponsiblePerson == "" {
			newOrder.ResponsiblePerson = user.RealName
		}
		if newOrder.CurrentHandler == "" {
			newOrder.CurrentHandler = user.RealName
		}

		if err := database.CreateDeliveryOrder(newOrder); err != nil {
			detail.Success = false
			detail.ResultType = models.ImportNew
			detail.ErrorMessage = "创建失败：" + err.Error()
			failureCount++
		} else {
			detail.Success = true
			detail.ResultType = models.ImportNew
			detail.DeliveryID = newOrder.ID
			successCount++

			database.CreateAuditTrail(&models.AuditTrail{
				DeliveryID:   newOrder.ID,
				Action:       "批量导入新增",
				OldStatus:    "",
				NewStatus:    string(models.StatusPending),
				OperatorID:   user.ID,
				OperatorName: user.RealName,
				OperatorRole: user.Role,
				Remark:       fmt.Sprintf("批次%s：批量导入新增单据", batchNo),
			})
		}
		details = append(details, detail)
	}

	record := &models.ImportRecord{
		BatchNo:      batchNo,
		ImportedBy:   user.RealName,
		FileName:     req.FileName,
		TotalCount:   len(req.Rows),
		SuccessCount: successCount,
		FailureCount: failureCount,
		RetryCount:   0,
	}

	if err := database.CreateImportRecordAndDetails(record, details); err != nil {
		errorResponse(w, "导入记录保存失败", http.StatusInternalServerError)
		return
	}

	jsonResponse(w, map[string]interface{}{
		"record":  record,
		"details": details,
	}, http.StatusOK)
}

func RetryImport(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	recordID := chi.URLParam(r, "id")

	oldRecord, err := database.GetImportRecordByID(recordID)
	if err != nil {
		errorResponse(w, "导入记录不存在", http.StatusNotFound)
		return
	}

	oldDetails, err := database.GetImportDetails(recordID)
	if err != nil {
		errorResponse(w, "获取导入详情失败", http.StatusInternalServerError)
		return
	}

	var req struct {
		Corrections []struct {
			DetailID          string  `json:"detailId"`
			StoreName         string  `json:"storeName"`
			TotalAmount       float64 `json:"totalAmount"`
			ResponsiblePerson string  `json:"responsiblePerson"`
			Priority          string  `json:"priority"`
			Deadline          string  `json:"deadline"`
			CurrentHandler    string  `json:"currentHandler"`
			LoadingDetail     string  `json:"loadingDetail"`
			SignDetail        string  `json:"signDetail"`
			DifferenceNote    string  `json:"differenceNote"`
			AuditRemark       string  `json:"auditRemark"`
		} `json:"corrections"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	type correctionItem = struct {
		DetailID          string  `json:"detailId"`
		StoreName         string  `json:"storeName"`
		TotalAmount       float64 `json:"totalAmount"`
		ResponsiblePerson string  `json:"responsiblePerson"`
		Priority          string  `json:"priority"`
		Deadline          string  `json:"deadline"`
		CurrentHandler    string  `json:"currentHandler"`
		LoadingDetail     string  `json:"loadingDetail"`
		SignDetail        string  `json:"signDetail"`
		DifferenceNote    string  `json:"differenceNote"`
		AuditRemark       string  `json:"auditRemark"`
	}
	correctionMap := make(map[string]*correctionItem)
	for i := range req.Corrections {
		c := &req.Corrections[i]
		correctionMap[c.DetailID] = c
	}

	newDetails := []models.ImportDetail{}
	successCount := 0
	failureCount := 0

	for _, od := range oldDetails {
		if od.Success {
			continue
		}

		var row ImportRow
		if od.RawRowData != "" {
			_ = json.Unmarshal([]byte(od.RawRowData), &row)
		} else {
			row = ImportRow{OrderNo: od.OrderNo}
		}

		if corr, ok := correctionMap[od.ID]; ok {
			if corr.StoreName != "" {
				row.StoreName = corr.StoreName
			}
			if corr.TotalAmount > 0 {
				row.TotalAmount = corr.TotalAmount
			}
			if corr.ResponsiblePerson != "" {
				row.ResponsiblePerson = corr.ResponsiblePerson
			}
			if corr.Priority != "" {
				row.Priority = corr.Priority
			}
			if corr.Deadline != "" {
				row.Deadline = corr.Deadline
			}
			if corr.CurrentHandler != "" {
				row.CurrentHandler = corr.CurrentHandler
			}
			if corr.LoadingDetail != "" {
				row.LoadingDetail = corr.LoadingDetail
			}
			if corr.SignDetail != "" {
				row.SignDetail = corr.SignDetail
			}
			if corr.DifferenceNote != "" {
				row.DifferenceNote = corr.DifferenceNote
			}
			if corr.AuditRemark != "" {
				row.AuditRemark = corr.AuditRemark
			}
		}

		rawRowJSON, _ := json.Marshal(row)
		detail := models.ImportDetail{
			OrderNo:          od.OrderNo,
			RowIndex:         od.RowIndex,
			IsRetry:          true,
			OriginalDetailID: od.ID,
			RawRowData:       string(rawRowJSON),
		}

		existing, _ := database.GetDeliveryOrderByOrderNo(od.OrderNo)
		if existing != nil && existing.Status == models.StatusCompleted {
			detail.Success = false
			detail.ResultType = models.ImportConflict
			detail.ErrorMessage = "仍然冲突：订单已归档"
			detail.DeliveryID = existing.ID
			failureCount++
			newDetails = append(newDetails, detail)
			continue
		}

		if existing == nil {
			newOrder := &models.DeliveryOrder{
				OrderNo:           row.OrderNo,
				StoreName:         row.StoreName,
				DeliveryDate:      time.Now(),
				TotalAmount:       row.TotalAmount,
				Status:            models.StatusPending,
				ResponsiblePerson: row.ResponsiblePerson,
				Priority:          models.PriorityMedium,
				Deadline:          time.Now().AddDate(0, 0, 3),
				CurrentHandler:    user.RealName,
				LoadingDetail:     row.LoadingDetail,
				SignDetail:        row.SignDetail,
				DifferenceNote:    row.DifferenceNote,
				AuditRemark:       row.AuditRemark,
				ExceptionTags:     []string{},
			}
			if row.Priority != "" {
				newOrder.Priority = models.Priority(row.Priority)
			}
			if t, err := time.Parse("2006-01-02", row.Deadline); err == nil {
				newOrder.Deadline = t
			}
			if newOrder.ResponsiblePerson == "" {
				newOrder.ResponsiblePerson = user.RealName
			}
			if row.CurrentHandler != "" {
				newOrder.CurrentHandler = row.CurrentHandler
			}
			if err := database.CreateDeliveryOrder(newOrder); err != nil {
				detail.Success = false
				detail.ResultType = models.ImportNew
				detail.ErrorMessage = "重试失败：" + err.Error()
				failureCount++
			} else {
				detail.Success = true
				detail.ResultType = models.ImportNew
				detail.DeliveryID = newOrder.ID
				successCount++
				remark := fmt.Sprintf("重试导入新增：原详情ID %s，创建新单据", od.ID)
				if _, ok := correctionMap[od.ID]; ok {
					remark += "（含补正数据）"
				}
				database.CreateAuditTrail(&models.AuditTrail{
					DeliveryID:   newOrder.ID,
					Action:       "重试导入新增",
					OldStatus:    "",
					NewStatus:    string(models.StatusPending),
					OperatorID:   user.ID,
					OperatorName: user.RealName,
					OperatorRole: user.Role,
					Remark:       remark,
				})
			}
		} else {
			oldStatus := existing.Status
			existing.Status = models.StatusPending
			if row.StoreName != "" {
				existing.StoreName = row.StoreName
			}
			if row.TotalAmount > 0 {
				existing.TotalAmount = row.TotalAmount
			}
			if row.ResponsiblePerson != "" {
				existing.ResponsiblePerson = row.ResponsiblePerson
			}
			if row.Priority != "" {
				existing.Priority = models.Priority(row.Priority)
			}
			if row.CurrentHandler != "" {
				existing.CurrentHandler = row.CurrentHandler
			} else {
				existing.CurrentHandler = user.RealName
			}
			if row.LoadingDetail != "" {
				existing.LoadingDetail = row.LoadingDetail
			}
			if row.SignDetail != "" {
				existing.SignDetail = row.SignDetail
			}
			if row.DifferenceNote != "" {
				existing.DifferenceNote = row.DifferenceNote
			}
			if row.AuditRemark != "" {
				existing.AuditRemark = row.AuditRemark
			}
			if t, err := time.Parse("2006-01-02", row.Deadline); err == nil {
				existing.Deadline = t
			}
			existing.Version++

			if err := database.UpdateDeliveryOrder(existing); err != nil {
				detail.Success = false
				detail.ResultType = models.ImportOverwrite
				detail.ErrorMessage = "重试失败：" + err.Error()
				detail.DeliveryID = existing.ID
				failureCount++
			} else {
				detail.Success = true
				detail.ResultType = models.ImportOverwrite
				detail.DeliveryID = existing.ID
				successCount++
				remark := fmt.Sprintf("重试导入覆盖：原详情ID %s，覆盖更新为v%d", od.ID, existing.Version)
				if _, ok := correctionMap[od.ID]; ok {
					remark += "（含补正数据）"
				}
				database.CreateAuditTrail(&models.AuditTrail{
					DeliveryID:   existing.ID,
					Action:       "重试导入覆盖",
					OldStatus:    string(oldStatus),
					NewStatus:    string(models.StatusPending),
					OperatorID:   user.ID,
					OperatorName: user.RealName,
					OperatorRole: user.Role,
					Remark:       remark,
				})
			}
		}
		newDetails = append(newDetails, detail)
	}

	newBatchNo := fmt.Sprintf("BATCH%s_R%d", time.Now().Format("20060102150405"), oldRecord.RetryCount+1)
	record := &models.ImportRecord{
		BatchNo:      newBatchNo,
		ImportedBy:   user.RealName,
		FileName:     oldRecord.FileName + " (重试)",
		TotalCount:   len(newDetails),
		SuccessCount: successCount,
		FailureCount: failureCount,
		RetryCount:   oldRecord.RetryCount + 1,
	}

	if err := database.CreateImportRecordAndDetails(record, newDetails); err != nil {
		errorResponse(w, "重试记录保存失败", http.StatusInternalServerError)
		return
	}

	database.IncrementImportRetryCount(recordID)

	jsonResponse(w, map[string]interface{}{
		"record":  record,
		"details": newDetails,
	}, http.StatusOK)
}

func GetImportRecords(w http.ResponseWriter, r *http.Request) {
	records, err := database.GetImportRecords()
	if err != nil {
		errorResponse(w, "获取导入记录失败", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, records, http.StatusOK)
}

func GetImportRecordDetails(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	record, err := database.GetImportRecordByID(id)
	if err != nil {
		errorResponse(w, "导入记录不存在", http.StatusNotFound)
		return
	}
	details, err := database.GetImportDetails(id)
	if err != nil {
		errorResponse(w, "获取导入详情失败", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, map[string]interface{}{
		"record":  record,
		"details": details,
	}, http.StatusOK)
}

func UploadAttachment(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := middleware.GetUserFromContext(r.Context())

	_, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	var req struct {
		FileName string `json:"fileName"`
		FileType string `json:"fileType"`
		FileURL  string `json:"fileUrl"`
		Category string `json:"category"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	att := &models.Attachment{
		DeliveryID: id,
		FileName:   req.FileName,
		FileType:   req.FileType,
		FileURL:    req.FileURL,
		UploadedBy: user.RealName,
		Category:   req.Category,
	}
	if att.Category == "" {
		att.Category = "其他"
	}

	if err := database.CreateAttachment(att); err != nil {
		errorResponse(w, "上传附件失败", http.StatusInternalServerError)
		return
	}

	database.CreateAuditTrail(&models.AuditTrail{
		DeliveryID:   id,
		Action:       "上传附件",
		OldStatus:    "",
		NewStatus:    "",
		OperatorID:   user.ID,
		OperatorName: user.RealName,
		OperatorRole: user.Role,
		Remark:       fmt.Sprintf("上传附件：%s", req.FileName),
	})

	jsonResponse(w, att, http.StatusOK)
}

func DeleteAttachment(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	_ = id
	attachmentID := chi.URLParam(r, "attachmentId")
	user := middleware.GetUserFromContext(r.Context())

	if err := database.DeleteAttachment(attachmentID); err != nil {
		errorResponse(w, "删除附件失败", http.StatusInternalServerError)
		return
	}

	database.CreateAuditTrail(&models.AuditTrail{
		DeliveryID:   id,
		Action:       "删除附件",
		OldStatus:    "",
		NewStatus:    "",
		OperatorID:   user.ID,
		OperatorName: user.RealName,
		OperatorRole: user.Role,
		Remark:       "删除附件",
	})

	jsonResponse(w, map[string]string{"message": "删除成功"}, http.StatusOK)
}

func GetAuditTrails(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	trails, err := database.GetAuditTrails(id)
	if err != nil {
		errorResponse(w, "获取审计轨迹失败", http.StatusInternalServerError)
		return
	}
	jsonResponse(w, trails, http.StatusOK)
}

func AddAuditRemark(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	user := middleware.GetUserFromContext(r.Context())

	existing, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	var req struct {
		Remark string `json:"remark"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	if req.Remark == "" {
		errorResponse(w, "备注不能为空", http.StatusBadRequest)
		return
	}

	database.CreateAuditTrail(&models.AuditTrail{
		DeliveryID:   existing.ID,
		Action:       "添加备注",
		OldStatus:    string(existing.Status),
		NewStatus:    string(existing.Status),
		OperatorID:   user.ID,
		OperatorName: user.RealName,
		OperatorRole: user.Role,
		Remark:       req.Remark,
	})

	if existing.AuditRemark == "" {
		existing.AuditRemark = req.Remark
	} else {
		existing.AuditRemark = existing.AuditRemark + "\n" + time.Now().Format("2006-01-02 15:04") + " " + user.RealName + ": " + req.Remark
	}
	existing.Version++
	database.UpdateDeliveryOrder(existing)

	jsonResponse(w, map[string]string{"message": "备注添加成功"}, http.StatusOK)
}

func ValidateBeforeArchive(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	order, err := database.GetDeliveryOrderByID(id)
	if err != nil {
		errorResponse(w, "配送出库单不存在", http.StatusNotFound)
		return
	}

	issues := []string{}

	attachments, _ := database.GetAttachments(id)
	hasSignAttachment := false
	hasLoadingAttachment := false
	for _, a := range attachments {
		if strings.Contains(a.Category, "签收") || strings.Contains(a.FileName, "签收") {
			hasSignAttachment = true
		}
		if strings.Contains(a.Category, "装车") || strings.Contains(a.FileName, "装车") {
			hasLoadingAttachment = true
		}
	}

	if order.LoadingDetail == "" && !hasLoadingAttachment {
		issues = append(issues, "缺少配送装车信息或装车凭证")
	}
	if order.SignDetail == "" && !hasSignAttachment {
		issues = append(issues, "缺少门店签收信息或签收凭证")
	}
	if order.DifferenceNote == "" && len(order.ExceptionTags) > 0 {
		issues = append(issues, "存在异常标签但未填写差异反馈")
	}

	jsonResponse(w, map[string]interface{}{
		"canArchive": len(issues) == 0,
		"issues":     issues,
	}, http.StatusOK)
}

func _dummy() {
	_ = strconv.Itoa(0)
	_ = uuid.NewString()
}
