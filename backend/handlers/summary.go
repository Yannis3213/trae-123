package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"spare-parts-system/models"
)

type SummaryHandler struct {
	DB *sql.DB
}

func (h *SummaryHandler) Applications(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		`SELECT id, station_id, requisition_no, part_name, quantity, status, created_at FROM spare_part_applications ORDER BY created_at DESC`,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询申领摘要失败"})
		return
	}
	defer rows.Close()

	var items []models.SparePartApplication
	for rows.Next() {
		var item models.SparePartApplication
		var reqNo sql.NullString
		err := rows.Scan(&item.ID, &item.StationID, &reqNo, &item.PartName, &item.Quantity, &item.Status, &item.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析申领摘要数据失败"})
			return
		}
		if reqNo.Valid {
			item.RequisitionNo = reqNo.String
		}
		items = append(items, item)
	}
	if items == nil {
		items = []models.SparePartApplication{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(items)
}

func (h *SummaryHandler) Maintenance(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		`SELECT id, station_id, requisition_no, part_name, quantity, equipment, created_at FROM maintenance_usages ORDER BY created_at DESC`,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询维修使用摘要失败"})
		return
	}
	defer rows.Close()

	var items []models.MaintenanceUsage
	for rows.Next() {
		var item models.MaintenanceUsage
		var reqNo sql.NullString
		var equipment sql.NullString
		err := rows.Scan(&item.ID, &item.StationID, &reqNo, &item.PartName, &item.Quantity, &equipment, &item.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析维修使用数据失败"})
			return
		}
		if reqNo.Valid {
			item.RequisitionNo = reqNo.String
		}
		if equipment.Valid {
			item.Equipment = equipment.String
		}
		items = append(items, item)
	}
	if items == nil {
		items = []models.MaintenanceUsage{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(items)
}

func (h *SummaryHandler) Inventory(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		`SELECT id, station_id, requisition_no, part_name, quantity_change, reason, created_at FROM inventory_writebacks ORDER BY created_at DESC`,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询库存回写摘要失败"})
		return
	}
	defer rows.Close()

	var items []models.InventoryWriteback
	for rows.Next() {
		var item models.InventoryWriteback
		var reqNo sql.NullString
		var reason sql.NullString
		err := rows.Scan(&item.ID, &item.StationID, &reqNo, &item.PartName, &item.QuantityChange, &reason, &item.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析库存回写数据失败"})
			return
		}
		if reqNo.Valid {
			item.RequisitionNo = reqNo.String
		}
		if reason.Valid {
			item.Reason = reason.String
		}
		items = append(items, item)
	}
	if items == nil {
		items = []models.InventoryWriteback{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(items)
}

func (h *SummaryHandler) Stats(w http.ResponseWriter, r *http.Request) {
	var total, pendingCorrection, underReview, completed, rejected int
	var normal, outOfStock, timeout, returned, conflict int
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions").Scan(&total)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE status = 'pending_correction'").Scan(&pendingCorrection)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE status = 'under_review'").Scan(&underReview)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE status = 'completed'").Scan(&completed)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE status = 'rejected'").Scan(&rejected)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE scenario = 'normal'").Scan(&normal)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE scenario = 'out_of_stock'").Scan(&outOfStock)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE scenario = 'timeout'").Scan(&timeout)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE scenario = 'returned'").Scan(&returned)
	h.DB.QueryRow("SELECT COUNT(*) FROM spare_part_requisitions WHERE scenario = 'conflict'").Scan(&conflict)

	resp := models.StatsResponse{
		Total:             total,
		PendingCorrection: pendingCorrection,
		UnderReview:       underReview,
		Completed:         completed,
		Rejected:          rejected,
		Normal:            normal,
		OutOfStock:        outOfStock,
		Timeout:           timeout,
		Returned:          returned,
		Conflict:          conflict,
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *SummaryHandler) Breakdown(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		`SELECT s.name,
			SUM(CASE WHEN r.urgency = 'normal' THEN 1 ELSE 0 END),
			SUM(CASE WHEN r.urgency = 'urgent' THEN 1 ELSE 0 END),
			SUM(CASE WHEN r.urgency = 'critical' THEN 1 ELSE 0 END),
			COUNT(r.id)
		FROM spare_part_requisitions r
		JOIN stations s ON r.station_id = s.id
		GROUP BY s.name`,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询分布数据失败"})
		return
	}
	defer rows.Close()

	var items []models.StatsBreakdown
	for rows.Next() {
		var item models.StatsBreakdown
		if rows.Scan(&item.Station, &item.Normal, &item.Urgent, &item.Critical, &item.Total) == nil {
			items = append(items, item)
		}
	}
	if items == nil {
		items = []models.StatsBreakdown{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(items)
}
