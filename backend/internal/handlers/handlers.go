package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"travel-agency-system/internal/db"
	mw "travel-agency-system/internal/middleware"
	"travel-agency-system/internal/models"
)

func RegisterRoutes(r chi.Router) {
	r.Post("/api/login", Login)
	r.Get("/api/users", ListUsers)

	r.Route("/api/orders", func(r chi.Router) {
		r.Get("/", ListOrders)
		r.Get("/{id}", GetOrderDetail)
		r.Get("/{id}/records", GetOrderRecords)

		r.With(mw.RequireRole(string(models.RolePlanner))).Post("/", CreateOrder)

		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/assign", AssignOrders)
		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/batch-advance", BatchAdvance)
		r.With(mw.RequireRole(string(models.RoleOperator), string(models.RoleGuideChief))).Post("/{id}/exception", MarkException)
		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/{id}/close", CloseOrder)

		r.With(mw.RequireRole(string(models.RolePlanner), string(models.RoleGuideChief))).Post("/quotation/update", UpdateQuotation)
		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/quotation/verify", VerifyQuotation)

		r.With(mw.RequireRole(string(models.RoleGuideChief))).Post("/enrollment/submit", SubmitEnrollment)
		r.With(mw.RequireRole(string(models.RolePlanner), string(models.RoleGuideChief))).Post("/enrollment/update", UpdateEnrollment)
		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/enrollment/verify", VerifyEnrollment)

		r.With(mw.RequireRole(string(models.RoleGuideChief))).Post("/departure/submit", SubmitDeparture)
		r.With(mw.RequireRole(string(models.RolePlanner), string(models.RoleGuideChief))).Post("/departure/update", UpdateDeparture)
		r.With(mw.RequireRole(string(models.RoleOperator))).Post("/departure/verify", VerifyDeparture)
	})
}

func Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}

	user, pwd, err := db.GetUserByUsername(req.Username)
	if err != nil {
		writeErr(w, 500, "登录失败")
		return
	}
	if user == nil || pwd != req.Password {
		writeErr(w, 401, "用户名或密码错误")
		return
	}

	token := fmt.Sprintf("%s:%s", user.ID, user.Username)
	mw.JSONResponse(w, models.LoginResponse{User: *user, Token: token})
}

func ListUsers(w http.ResponseWriter, r *http.Request) {
	users, err := db.GetUsers()
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	mw.JSONResponse(w, users)
}

func ListOrders(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	status := q.Get("status")
	stage := q.Get("stage")
	routeName := q.Get("route_name")
	createdBy := q.Get("created_by")
	assignedTo := q.Get("assigned_to")

	orders, err := db.ListOrders(status, stage, routeName, createdBy, assignedTo)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	for i := range orders {
		rq, _ := dbGetRouteQuotation(orders[i].RouteQuotationID)
		orders[i].RouteQuotation = rq
	}
	mw.JSONResponse(w, orders)
}

func dbGetRouteQuotation(id string) (*models.RouteQuotation, error) {
	q := `SELECT id, order_id, route_name, departure_date, return_date, adult_price, child_price, adult_count, child_count, total_amount, quotation_desc, created_at, created_by, verification_status, verification_remark FROM route_quotations WHERE id = ?`
	var rq models.RouteQuotation
	var createdAt string
	err := db.DB.QueryRow(q, id).Scan(&rq.ID, &rq.OrderID, &rq.RouteName, &rq.DepartureDate, &rq.ReturnDate, &rq.AdultPrice, &rq.ChildPrice, &rq.AdultCount, &rq.ChildCount, &rq.TotalAmount, &rq.QuotationDesc, &createdAt, &rq.CreatedBy, &rq.VerificationStatus, &rq.VerificationRemark)
	if err != nil {
		return nil, nil
	}
	rq.CreatedAt, _ = time.Parse("2006-01-02 15:04:05-07:00", createdAt)
	return &rq, nil
}

func CreateOrder(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.CreateOrderRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}

	orderID := "o-" + newUUID()
	rqID := "rq-" + newUUID()
	orderNo := fmt.Sprintf("TO%s%04d", time.Now().Format("20060102"), time.Now().Unix()%10000)

	total := float64(req.AdultCount)*req.AdultPrice + float64(req.ChildCount)*req.ChildPrice
	if req.CreatedBy == "" {
		req.CreatedBy = ctx.UserID
	}

	rq := &models.RouteQuotation{
		ID:                 rqID,
		OrderID:            orderID,
		RouteName:          req.RouteName,
		DepartureDate:      req.DepartureDate,
		ReturnDate:         req.ReturnDate,
		AdultPrice:         req.AdultPrice,
		ChildPrice:         req.ChildPrice,
		AdultCount:         req.AdultCount,
		ChildCount:         req.ChildCount,
		TotalAmount:        total,
		QuotationDesc:      req.QuotationDesc,
		EvidenceURLs:       req.EvidenceURLs,
		Remark:             req.Remark,
		CreatedAt:          time.Now(),
		CreatedBy:          req.CreatedBy,
		VerificationStatus: models.VerificationPending,
	}
	if err := db.InsertRouteQuotation(rq); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	o := &models.TravelOrder{
		ID:                orderID,
		OrderNo:           orderNo,
		RouteQuotationID:  rqID,
		Status:            models.StatusPending,
		CurrentStage:      models.StageQuotation,
		CreatedAt:         time.Now(),
		UpdatedAt:         time.Now(),
		CreatedBy:         req.CreatedBy,
	}
	if err := db.InsertTravelOrder(o); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     orderID,
		RecordType:  models.RecordOriginal,
		Stage:       models.StageQuotation,
		Content:     fmt.Sprintf("创建订单：线路%s，总价%.2f元", req.RouteName, total),
		Source:      "计调专员创建",
		SubmittedBy: req.CreatedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.EvidenceURLs,
	})

	o.RouteQuotation = rq
	mw.JSONResponse(w, o)
}

func GetOrderDetail(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	o, err := db.GetOrder(id)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	mw.JSONResponse(w, o)
}

func GetOrderRecords(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	records, err := db.ListOrderRecords(id)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	mw.JSONResponse(w, records)
}

func AssignOrders(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.AssignOrderRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.Operator == "" {
		req.Operator = ctx.UserID
	}

	success := 0
	failed := 0
	for _, oid := range req.OrderIDs {
		o, err := db.GetOrder(oid)
		if err != nil {
			failed++
			continue
		}
		o.AssignedTo = req.AssignedTo
		if o.Status == models.StatusPending {
			o.Status = models.StatusProcessing
		}
		if err := db.UpdateTravelOrder(o); err != nil {
			failed++
			continue
		}
		_ = db.InsertOrderRecord(&models.OrderRecord{
			ID:          "rec-" + newUUID(),
			OrderID:     oid,
			RecordType:  models.RecordSupplementary,
			Stage:       o.CurrentStage,
			Content:     fmt.Sprintf("订单派发，指定处理人ID：%s", req.AssignedTo),
			Source:      "运营负责人派发",
			SubmittedBy: req.Operator,
			SubmittedAt: time.Now(),
		})
		success++
	}
	mw.JSONResponse(w, map[string]interface{}{"success": success, "failed": failed})
}

func BatchAdvance(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.BatchAdvanceRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.Operator == "" {
		req.Operator = ctx.UserID
	}

	results := make([]map[string]interface{}, 0)
	for _, oid := range req.OrderIDs {
		o, err := db.GetOrder(oid)
		if err != nil {
			results = append(results, map[string]interface{}{"id": oid, "status": "failed", "reason": "订单不存在"})
			continue
		}

		switch o.CurrentStage {
		case models.StageQuotation:
			if o.RouteQuotation != nil && o.RouteQuotation.VerificationStatus == models.VerificationPassed {
				o.CurrentStage = models.StageEnrollment
				_ = db.UpdateTravelOrder(o)
				_ = db.InsertOrderRecord(&models.OrderRecord{
					ID:          "rec-" + newUUID(),
					OrderID:     oid,
					RecordType:  models.RecordSupplementary,
					Stage:       models.StageEnrollment,
					Content:     "批量推进：线路报价已通过，进入报名确认阶段",
					Source:      "运营负责人批量推进",
					SubmittedBy: req.Operator,
					SubmittedAt: time.Now(),
				})
				results = append(results, map[string]interface{}{"id": oid, "status": "success", "stage": o.CurrentStage})
			} else {
				results = append(results, map[string]interface{}{"id": oid, "status": "failed", "reason": "线路报价未通过核验"})
			}
		case models.StageEnrollment:
			if o.EnrollmentConfirm != nil && o.EnrollmentConfirm.VerificationStatus == models.VerificationPassed {
				o.CurrentStage = models.StageDeparture
				_ = db.UpdateTravelOrder(o)
				_ = db.InsertOrderRecord(&models.OrderRecord{
					ID:          "rec-" + newUUID(),
					OrderID:     oid,
					RecordType:  models.RecordSupplementary,
					Stage:       models.StageDeparture,
					Content:     "批量推进：报名确认已通过，进入出团审核阶段",
					Source:      "运营负责人批量推进",
					SubmittedBy: req.Operator,
					SubmittedAt: time.Now(),
				})
				results = append(results, map[string]interface{}{"id": oid, "status": "success", "stage": o.CurrentStage})
			} else {
				results = append(results, map[string]interface{}{"id": oid, "status": "failed", "reason": "报名确认未通过核验"})
			}
		case models.StageDeparture:
			if o.DepartureReview != nil && o.DepartureReview.VerificationStatus == models.VerificationPassed {
				o.Status = models.StatusClosed
				o.CloseReason = "批量流程正常关闭"
				o.ReviewedBy = req.Operator
				_ = db.UpdateTravelOrder(o)
				_ = db.InsertOrderRecord(&models.OrderRecord{
					ID:          "rec-" + newUUID(),
					OrderID:     oid,
					RecordType:  models.RecordSupplementary,
					Stage:       models.StageDeparture,
					Content:     "批量推进：出团审核通过，订单关闭",
					Source:      "运营负责人批量推进",
					SubmittedBy: req.Operator,
					SubmittedAt: time.Now(),
				})
				results = append(results, map[string]interface{}{"id": oid, "status": "success", "stage": "已关闭"})
			} else {
				results = append(results, map[string]interface{}{"id": oid, "status": "failed", "reason": "出团审核未通过核验"})
			}
		default:
			results = append(results, map[string]interface{}{"id": oid, "status": "failed", "reason": "当前阶段无法推进"})
		}
	}
	mw.JSONResponse(w, results)
}

func MarkException(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	id := chi.URLParam(r, "id")
	var req models.ExceptionRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.Operator == "" {
		req.Operator = ctx.UserID
	}

	o, err := db.GetOrder(id)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	o.ExceptionReason = req.ExceptionReason
	if err := db.UpdateTravelOrder(o); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     id,
		RecordType:  models.RecordSupplementary,
		Stage:       o.CurrentStage,
		Content:     "标记异常：" + req.ExceptionReason,
		Source:      "异常处理流程",
		SubmittedBy: req.Operator,
		SubmittedAt: time.Now(),
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func CloseOrder(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	id := chi.URLParam(r, "id")
	var req models.CloseOrderRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.Operator == "" {
		req.Operator = ctx.UserID
	}

	o, err := db.GetOrder(id)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	o.Status = models.StatusClosed
	o.CloseReason = req.CloseReason
	o.ReviewedBy = req.Operator
	if err := db.UpdateTravelOrder(o); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     id,
		RecordType:  models.RecordSupplementary,
		Stage:       o.CurrentStage,
		Content:     "关闭订单：" + req.CloseReason,
		Source:      "运营负责人复核",
		SubmittedBy: req.Operator,
		SubmittedAt: time.Now(),
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func UpdateQuotation(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.UpdateQuotationRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.SubmittedBy == "" {
		req.SubmittedBy = ctx.UserID
	}

	var orderID string
	err := db.DB.QueryRow("SELECT order_id FROM route_quotations WHERE id = ?", req.ID).Scan(&orderID)
	if err != nil {
		writeErr(w, 404, "报价不存在")
		return
	}

	rq := &models.RouteQuotation{
		ID:                 req.ID,
		OrderID:            orderID,
		RouteName:          req.RouteName,
		DepartureDate:      req.DepartureDate,
		ReturnDate:         req.ReturnDate,
		AdultPrice:         req.AdultPrice,
		ChildPrice:         req.ChildPrice,
		AdultCount:         req.AdultCount,
		ChildCount:         req.ChildCount,
		TotalAmount:        req.TotalAmount,
		QuotationDesc:      req.QuotationDesc,
		EvidenceURLs:       req.EvidenceURLs,
		Remark:             req.Remark,
		VerificationStatus: models.VerificationPending,
	}
	if req.TotalAmount == 0 {
		rq.TotalAmount = float64(req.AdultCount)*req.AdultPrice + float64(req.ChildCount)*req.ChildPrice
	}
	if err := db.UpdateRouteQuotation(rq); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     orderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageQuotation,
		Content:     fmt.Sprintf("补正线路报价：%s，总价%.2f元", req.RouteName, rq.TotalAmount),
		Source:      "计调专员补正",
		SubmittedBy: req.SubmittedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.EvidenceURLs,
		FailReason:  req.FailReason,
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func VerifyQuotation(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.VerifyStageRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.ReviewedBy == "" {
		req.ReviewedBy = ctx.UserID
	}

	o, err := db.GetOrder(req.OrderID)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	if o.RouteQuotation == nil {
		writeErr(w, 400, "还未提交线路报价")
		return
	}
	if req.Pass {
		o.RouteQuotation.VerificationStatus = models.VerificationPassed
	} else {
		o.RouteQuotation.VerificationStatus = models.VerificationFailed
	}
	o.RouteQuotation.VerificationRemark = req.Remark
	if err := db.UpdateRouteQuotation(o.RouteQuotation); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	resultStr := "未通过"
	if req.Pass {
		resultStr = "通过"
	}
	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageQuotation,
		Content:     fmt.Sprintf("运营复核线路报价，结果：%s，说明：%s", resultStr, req.Remark),
		Source:      "运营负责人复核",
		SubmittedBy: req.ReviewedBy,
		SubmittedAt: time.Now(),
		FailReason: func() string {
			if !req.Pass {
				return req.Remark
			}
			return ""
		}(),
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func SubmitEnrollment(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.SubmitEnrollmentRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.SubmittedBy == "" {
		req.SubmittedBy = ctx.UserID
	}

	o, err := db.GetOrder(req.OrderID)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	if o.Status == models.StatusPending {
		writeErr(w, 400, "订单尚未派发")
		return
	}
	if o.EnrollmentConfirm != nil {
		writeErr(w, 400, "已存在报名确认，请使用更新接口补正")
		return
	}

	ecID := "ec-" + newUUID()
	ec := &models.EnrollmentConfirm{
		ID:                 ecID,
		OrderID:            req.OrderID,
		CustomerName:       req.CustomerName,
		CustomerPhone:      req.CustomerPhone,
		IDCardList:         req.IDCardList,
		PaymentStatus:      req.PaymentStatus,
		PaymentAmount:      req.PaymentAmount,
		SignEvidenceURLs:   req.SignEvidenceURLs,
		Remark:             req.Remark,
		CreatedAt:          time.Now(),
		CreatedBy:          req.SubmittedBy,
		VerificationStatus: models.VerificationPending,
	}
	if err := db.InsertEnrollmentConfirm(ec); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	if o.CurrentStage == models.StageQuotation && o.RouteQuotation != nil && o.RouteQuotation.VerificationStatus == models.VerificationPassed {
		o.CurrentStage = models.StageEnrollment
	}
	_ = db.UpdateTravelOrder(o)

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordOriginal,
		Stage:       models.StageEnrollment,
		Content:     fmt.Sprintf("提交报名确认：客户%s，金额%.2f元", req.CustomerName, req.PaymentAmount),
		Source:      "导游主管办理",
		SubmittedBy: req.SubmittedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.SignEvidenceURLs,
	})
	mw.JSONResponse(w, map[string]string{"status": "ok", "id": ecID})
}

func UpdateEnrollment(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.UpdateEnrollmentRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.SubmittedBy == "" {
		req.SubmittedBy = ctx.UserID
	}

	ec := &models.EnrollmentConfirm{
		ID:                 req.ID,
		OrderID:            req.OrderID,
		CustomerName:       req.CustomerName,
		CustomerPhone:      req.CustomerPhone,
		IDCardList:         req.IDCardList,
		PaymentStatus:      req.PaymentStatus,
		PaymentAmount:      req.PaymentAmount,
		SignEvidenceURLs:   req.SignEvidenceURLs,
		Remark:             req.Remark,
		VerificationStatus: models.VerificationPending,
	}
	if err := db.UpdateEnrollmentConfirm(ec); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageEnrollment,
		Content:     fmt.Sprintf("补正报名确认：客户%s，金额%.2f元", req.CustomerName, req.PaymentAmount),
		Source:      "补正流程",
		SubmittedBy: req.SubmittedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.SignEvidenceURLs,
		FailReason:  req.FailReason,
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func VerifyEnrollment(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.VerifyStageRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.ReviewedBy == "" {
		req.ReviewedBy = ctx.UserID
	}

	o, err := db.GetOrder(req.OrderID)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	if o.EnrollmentConfirm == nil {
		writeErr(w, 400, "还未提交报名确认")
		return
	}

	if req.Pass {
		o.EnrollmentConfirm.VerificationStatus = models.VerificationPassed
	} else {
		o.EnrollmentConfirm.VerificationStatus = models.VerificationFailed
	}
	o.EnrollmentConfirm.VerificationRemark = req.Remark
	if err := db.UpdateEnrollmentConfirm(o.EnrollmentConfirm); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	resultStr := "未通过"
	if req.Pass {
		resultStr = "通过"
	}
	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageEnrollment,
		Content:     fmt.Sprintf("运营复核报名确认，结果：%s，说明：%s", resultStr, req.Remark),
		Source:      "运营负责人复核",
		SubmittedBy: req.ReviewedBy,
		SubmittedAt: time.Now(),
		FailReason: func() string {
			if !req.Pass {
				return req.Remark
			}
			return ""
		}(),
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func SubmitDeparture(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.SubmitDepartureRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.SubmittedBy == "" {
		req.SubmittedBy = ctx.UserID
	}

	o, err := db.GetOrder(req.OrderID)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	if o.Status == models.StatusPending {
		writeErr(w, 400, "订单尚未派发")
		return
	}
	if o.DepartureReview != nil {
		writeErr(w, 400, "已存在出团审核，请使用更新接口补正")
		return
	}

	drID := "dr-" + newUUID()
	dr := &models.DepartureReview{
		ID:                 drID,
		OrderID:            req.OrderID,
		GuideName:          req.GuideName,
		GuidePhone:         req.GuidePhone,
		VehiclePlate:       req.VehiclePlate,
		DriverName:         req.DriverName,
		DepartureTime:      req.DepartureTime,
		ChecklistItems:     req.ChecklistItems,
		EvidenceURLs:       req.EvidenceURLs,
		Remark:             req.Remark,
		CreatedAt:          time.Now(),
		CreatedBy:          req.SubmittedBy,
		VerificationStatus: models.VerificationPending,
	}
	if err := db.InsertDepartureReview(dr); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	if o.CurrentStage == models.StageEnrollment && o.EnrollmentConfirm != nil && o.EnrollmentConfirm.VerificationStatus == models.VerificationPassed {
		o.CurrentStage = models.StageDeparture
	}
	_ = db.UpdateTravelOrder(o)

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordOriginal,
		Stage:       models.StageDeparture,
		Content:     fmt.Sprintf("提交出团审核：导游%s，车牌%s", req.GuideName, req.VehiclePlate),
		Source:      "导游主管办理",
		SubmittedBy: req.SubmittedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.EvidenceURLs,
	})
	mw.JSONResponse(w, map[string]string{"status": "ok", "id": drID})
}

func UpdateDeparture(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.UpdateDepartureRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.SubmittedBy == "" {
		req.SubmittedBy = ctx.UserID
	}

	dr := &models.DepartureReview{
		ID:                 req.ID,
		OrderID:            req.OrderID,
		GuideName:          req.GuideName,
		GuidePhone:         req.GuidePhone,
		VehiclePlate:       req.VehiclePlate,
		DriverName:         req.DriverName,
		DepartureTime:      req.DepartureTime,
		ChecklistItems:     req.ChecklistItems,
		EvidenceURLs:       req.EvidenceURLs,
		Remark:             req.Remark,
		VerificationStatus: models.VerificationPending,
	}
	if err := db.UpdateDepartureReview(dr); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageDeparture,
		Content:     fmt.Sprintf("补正出团审核：导游%s，车牌%s", req.GuideName, req.VehiclePlate),
		Source:      "补正流程",
		SubmittedBy: req.SubmittedBy,
		SubmittedAt: time.Now(),
		EvidenceURLs: req.EvidenceURLs,
		FailReason:  req.FailReason,
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func VerifyDeparture(w http.ResponseWriter, r *http.Request) {
	ctx := mw.GetAuthContext(r)
	var req models.VerifyStageRequest
	if err := mw.ReadJSON(r, &req); err != nil {
		writeErr(w, 400, "参数错误")
		return
	}
	if req.ReviewedBy == "" {
		req.ReviewedBy = ctx.UserID
	}

	o, err := db.GetOrder(req.OrderID)
	if err != nil {
		writeErr(w, 404, "订单不存在")
		return
	}
	if o.DepartureReview == nil {
		writeErr(w, 400, "还未提交出团审核")
		return
	}

	if req.Pass {
		o.DepartureReview.VerificationStatus = models.VerificationPassed
	} else {
		o.DepartureReview.VerificationStatus = models.VerificationFailed
	}
	o.DepartureReview.VerificationRemark = req.Remark
	if err := db.UpdateDepartureReview(o.DepartureReview); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	resultStr := "未通过"
	if req.Pass {
		resultStr = "通过"
	}
	_ = db.InsertOrderRecord(&models.OrderRecord{
		ID:          "rec-" + newUUID(),
		OrderID:     req.OrderID,
		RecordType:  models.RecordSupplementary,
		Stage:       models.StageDeparture,
		Content:     fmt.Sprintf("运营复核出团审核，结果：%s，说明：%s", resultStr, req.Remark),
		Source:      "运营负责人复核",
		SubmittedBy: req.ReviewedBy,
		SubmittedAt: time.Now(),
		FailReason: func() string {
			if !req.Pass {
				return req.Remark
			}
			return ""
		}(),
	})
	mw.JSONResponse(w, map[string]string{"status": "ok"})
}

func newUUID() string {
	return uuid.New().String()[:8]
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]interface{}{"error": msg, "code": code})
}
