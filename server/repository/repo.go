package repository

import (
	"database/sql"
	"fmt"
	"strings"
	"time"

	"guide-dispatch-server/db"
	"guide-dispatch-server/model"
)

type Repository struct{}

func NewRepository() *Repository {
	return &Repository{}
}

func (r *Repository) GetUserByUsername(username string) (*model.User, error) {
	u := &model.User{}
	err := db.DB.QueryRow(
		"SELECT id, username, password_hash, display_name, role FROM users WHERE username = ?",
		username,
	).Scan(&u.ID, &u.Username, &u.PasswordHash, &u.DisplayName, &u.Role)
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) GetUserByID(id int64) (*model.User, error) {
	u := &model.User{}
	err := db.DB.QueryRow(
		"SELECT id, username, password_hash, display_name, role FROM users WHERE id = ?",
		id,
	).Scan(&u.ID, &u.Username, &u.PasswordHash, &u.DisplayName, &u.Role)
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) UpdateExpiryStatuses() error {
	today := time.Now().Format("2006-01-02")
	_, err := db.DB.Exec(`
		UPDATE guide_dispatches SET expiry_status = CASE
			WHEN julianday(due_date) - julianday(?) > 3 THEN 'normal'
			WHEN julianday(due_date) - julianday(?) BETWEEN 1 AND 3 THEN 'approaching'
			ELSE 'overdue'
		END
	`, today, today)
	return err
}

func (r *Repository) ListDispatches(q model.DispatchListQuery) ([]model.GuideDispatch, int, error) {
	var conditions []string
	var args []interface{}

	if q.Status != "" {
		conditions = append(conditions, "gd.status = ?")
		args = append(args, q.Status)
	}
	if q.ExpiryStatus != "" {
		conditions = append(conditions, "gd.expiry_status = ?")
		args = append(args, q.ExpiryStatus)
	}
	if q.GuideName != "" {
		conditions = append(conditions, "gd.guide_name LIKE ?")
		args = append(args, "%"+q.GuideName+"%")
	}
	if q.GroupNo != "" {
		conditions = append(conditions, "gd.group_no LIKE ?")
		args = append(args, "%"+q.GroupNo+"%")
	}
	if q.DateFrom != "" {
		conditions = append(conditions, "gd.departure_date >= ?")
		args = append(args, q.DateFrom)
	}
	if q.DateTo != "" {
		conditions = append(conditions, "gd.departure_date <= ?")
		args = append(args, q.DateTo)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countSQL := fmt.Sprintf("SELECT COUNT(*) FROM guide_dispatches gd %s", whereClause)
	if err := db.DB.QueryRow(countSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	if q.Page <= 0 {
		q.Page = 1
	}
	if q.PageSize <= 0 {
		q.PageSize = 20
	}
	offset := (q.Page - 1) * q.PageSize

	querySQL := fmt.Sprintf(
		`SELECT gd.id, gd.group_no, gd.guide_name, gd.guide_phone, gd.route_name,
		gd.departure_date, gd.return_date, gd.tourist_count, gd.status,
		gd.expiry_status, gd.due_date, gd.current_stage, gd.created_by,
		COALESCE(u.display_name, '') as created_by_name,
		gd.created_at, gd.updated_at
		FROM guide_dispatches gd
		LEFT JOIN users u ON gd.created_by = u.id
		%s ORDER BY gd.created_at DESC LIMIT ? OFFSET ?`,
		whereClause,
	)
	queryArgs := append(args, q.PageSize, offset)

	rows, err := db.DB.Query(querySQL, queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var dispatches []model.GuideDispatch
	for rows.Next() {
		var d model.GuideDispatch
		if err := rows.Scan(
			&d.ID, &d.GroupNo, &d.GuideName, &d.GuidePhone, &d.RouteName,
			&d.DepartureDate, &d.ReturnDate, &d.TouristCount, &d.Status,
			&d.ExpiryStatus, &d.DueDate, &d.CurrentStage, &d.CreatedBy,
			&d.CreatedByName, &d.CreatedAt, &d.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		dispatches = append(dispatches, d)
	}

	return dispatches, total, nil
}

func (r *Repository) GetDispatchByID(id int64) (*model.GuideDispatch, error) {
	d := &model.GuideDispatch{}
	err := db.DB.QueryRow(
		`SELECT gd.id, gd.group_no, gd.guide_name, gd.guide_phone, gd.route_name,
		gd.departure_date, gd.return_date, gd.tourist_count, gd.status,
		gd.expiry_status, gd.due_date, gd.current_stage, gd.created_by,
		COALESCE(u.display_name, '') as created_by_name,
		gd.created_at, gd.updated_at
		FROM guide_dispatches gd
		LEFT JOIN users u ON gd.created_by = u.id
		WHERE gd.id = ?`, id,
	).Scan(&d.ID, &d.GroupNo, &d.GuideName, &d.GuidePhone, &d.RouteName,
		&d.DepartureDate, &d.ReturnDate, &d.TouristCount, &d.Status,
		&d.ExpiryStatus, &d.DueDate, &d.CurrentStage, &d.CreatedBy,
		&d.CreatedByName, &d.CreatedAt, &d.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return d, nil
}

func (r *Repository) CreateDispatch(d *model.GuideDispatch, di *model.DispatchInfo) (int64, error) {
	tx, err := db.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	res, err := tx.Exec(
		`INSERT INTO guide_dispatches
		(group_no, guide_name, guide_phone, route_name, departure_date, return_date, tourist_count, status, expiry_status, due_date, current_stage, created_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		d.GroupNo, d.GuideName, d.GuidePhone, d.RouteName, d.DepartureDate,
		d.ReturnDate, d.TouristCount, d.Status, d.ExpiryStatus, d.DueDate,
		d.CurrentStage, d.CreatedBy,
	)
	if err != nil {
		return 0, err
	}
	dispatchID, _ := res.LastInsertId()

	_, err = tx.Exec(
		`INSERT INTO dispatch_infos (dispatch_id, guide_id_card, guide_license_no, dispatch_date, dispatch_remark)
		VALUES (?, ?, ?, ?, ?)`,
		dispatchID, di.GuideIDCard, di.GuideLicenseNo, di.DispatchDate, di.DispatchRemark,
	)
	if err != nil {
		return 0, err
	}

	if err := tx.Commit(); err != nil {
		return 0, err
	}

	return dispatchID, nil
}

func (r *Repository) UpdateDispatch(d *model.GuideDispatch) error {
	_, err := db.DB.Exec(
		`UPDATE guide_dispatches SET
		group_no = ?, guide_name = ?, guide_phone = ?, route_name = ?,
		departure_date = ?, return_date = ?, tourist_count = ?,
		status = ?, expiry_status = ?, due_date = ?, current_stage = ?,
		updated_at = ?
		WHERE id = ?`,
		d.GroupNo, d.GuideName, d.GuidePhone, d.RouteName,
		d.DepartureDate, d.ReturnDate, d.TouristCount,
		d.Status, d.ExpiryStatus, d.DueDate, d.CurrentStage,
		time.Now().Format("2006-01-02 15:04:05"),
		d.ID,
	)
	return err
}

func (r *Repository) UpdateDispatchInfo(di *model.DispatchInfo) error {
	_, err := db.DB.Exec(
		`UPDATE dispatch_infos SET
		guide_id_card = ?, guide_license_no = ?, dispatch_date = ?, dispatch_remark = ?
		WHERE dispatch_id = ?`,
		di.GuideIDCard, di.GuideLicenseNo, di.DispatchDate, di.DispatchRemark,
		di.DispatchID,
	)
	return err
}

func (r *Repository) GetDispatchInfo(dispatchID int64) (*model.DispatchInfo, error) {
	di := &model.DispatchInfo{}
	err := db.DB.QueryRow(
		`SELECT id, dispatch_id, guide_id_card, guide_license_no, dispatch_date, dispatch_remark
		FROM dispatch_infos WHERE dispatch_id = ?`, dispatchID,
	).Scan(&di.ID, &di.DispatchID, &di.GuideIDCard, &di.GuideLicenseNo, &di.DispatchDate, &di.DispatchRemark)
	if err != nil {
		return nil, err
	}
	return di, nil
}

func (r *Repository) GetItineraryConfirmation(dispatchID int64) (*model.ItineraryConfirmation, error) {
	ic := &model.ItineraryConfirmation{}
	err := db.DB.QueryRow(
		`SELECT id, dispatch_id, confirmation_date, confirmed_by, confirmation_remark, is_confirmed
		FROM itinerary_confirmations WHERE dispatch_id = ?`, dispatchID,
	).Scan(&ic.ID, &ic.DispatchID, &ic.ConfirmationDate, &ic.ConfirmedBy, &ic.ConfirmationRemark, &ic.IsConfirmed)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return ic, nil
}

func (r *Repository) CreateItineraryConfirmation(ic *model.ItineraryConfirmation) error {
	isConfirmed := 0
	if ic.IsConfirmed {
		isConfirmed = 1
	}
	res, err := db.DB.Exec(
		`INSERT INTO itinerary_confirmations (dispatch_id, confirmation_date, confirmed_by, confirmation_remark, is_confirmed)
		VALUES (?, ?, ?, ?, ?)`,
		ic.DispatchID, ic.ConfirmationDate, ic.ConfirmedBy, ic.ConfirmationRemark, isConfirmed,
	)
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	ic.ID = id
	return nil
}

func (r *Repository) GetPostEvaluation(dispatchID int64) (*model.PostEvaluation, error) {
	pe := &model.PostEvaluation{}
	err := db.DB.QueryRow(
		`SELECT id, dispatch_id, evaluation_score, evaluation_content, evaluator, evaluation_date
		FROM post_evaluations WHERE dispatch_id = ?`, dispatchID,
	).Scan(&pe.ID, &pe.DispatchID, &pe.EvaluationScore, &pe.EvaluationContent, &pe.Evaluator, &pe.EvaluationDate)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return pe, nil
}

func (r *Repository) CreatePostEvaluation(pe *model.PostEvaluation) error {
	res, err := db.DB.Exec(
		`INSERT INTO post_evaluations (dispatch_id, evaluation_score, evaluation_content, evaluator, evaluation_date)
		VALUES (?, ?, ?, ?, ?)`,
		pe.DispatchID, pe.EvaluationScore, pe.EvaluationContent, pe.Evaluator, pe.EvaluationDate,
	)
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	pe.ID = id
	return nil
}

func (r *Repository) GetAttachments(dispatchID int64) ([]model.Attachment, error) {
	rows, err := db.DB.Query(
		`SELECT id, dispatch_id, file_name, file_path, file_size, uploaded_by, uploaded_at
		FROM attachments WHERE dispatch_id = ? ORDER BY uploaded_at DESC`, dispatchID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var attachments []model.Attachment
	for rows.Next() {
		var a model.Attachment
		if err := rows.Scan(&a.ID, &a.DispatchID, &a.FileName, &a.FilePath, &a.FileSize, &a.UploadedBy, &a.UploadedAt); err != nil {
			return nil, err
		}
		attachments = append(attachments, a)
	}
	return attachments, nil
}

func (r *Repository) CreateAttachment(a *model.Attachment) error {
	res, err := db.DB.Exec(
		`INSERT INTO attachments (dispatch_id, file_name, file_path, file_size, uploaded_by)
		VALUES (?, ?, ?, ?, ?)`,
		a.DispatchID, a.FileName, a.FilePath, a.FileSize, a.UploadedBy,
	)
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	a.ID = id
	return nil
}

func (r *Repository) GetAuditTrails(dispatchID int64) ([]model.AuditTrail, error) {
	rows, err := db.DB.Query(
		`SELECT id, dispatch_id, operator, operator_role, action, detail, created_at
		FROM audit_trails WHERE dispatch_id = ? ORDER BY created_at ASC`, dispatchID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var trails []model.AuditTrail
	for rows.Next() {
		var t model.AuditTrail
		if err := rows.Scan(&t.ID, &t.DispatchID, &t.Operator, &t.OperatorRole, &t.Action, &t.Detail, &t.CreatedAt); err != nil {
			return nil, err
		}
		trails = append(trails, t)
	}
	return trails, nil
}

func (r *Repository) CreateAuditTrail(t *model.AuditTrail) error {
	res, err := db.DB.Exec(
		`INSERT INTO audit_trails (dispatch_id, operator, operator_role, action, detail)
		VALUES (?, ?, ?, ?, ?)`,
		t.DispatchID, t.Operator, t.OperatorRole, t.Action, t.Detail,
	)
	if err != nil {
		return err
	}
	id, _ := res.LastInsertId()
	t.ID = id
	return nil
}

func (r *Repository) GetStats() (*model.StatsResponse, error) {
	stats := &model.StatsResponse{}

	err := db.DB.QueryRow("SELECT COUNT(*) FROM guide_dispatches").Scan(&stats.Total)
	if err != nil {
		return nil, err
	}

	rows, err := db.DB.Query("SELECT status, COUNT(*) FROM guide_dispatches GROUP BY status")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var status string
		var count int
		if err := rows.Scan(&status, &count); err != nil {
			return nil, err
		}
		switch status {
		case "pending_correction":
			stats.PendingCorrection = count
		case "under_review":
			stats.UnderReview = count
		case "completed":
			stats.Completed = count
		}
	}

	rows2, err := db.DB.Query("SELECT expiry_status, COUNT(*) FROM guide_dispatches GROUP BY expiry_status")
	if err != nil {
		return nil, err
	}
	defer rows2.Close()
	for rows2.Next() {
		var status string
		var count int
		if err := rows2.Scan(&status, &count); err != nil {
			return nil, err
		}
		switch status {
		case "normal":
			stats.Normal = count
		case "approaching":
			stats.Approaching = count
		case "overdue":
			stats.Overdue = count
		}
	}

	return stats, nil
}

func (r *Repository) GetDispatchesByIDs(ids []int64) ([]model.GuideDispatch, error) {
	if len(ids) == 0 {
		return nil, nil
	}

	placeholders := make([]string, len(ids))
	args := make([]interface{}, len(ids))
	for i, id := range ids {
		placeholders[i] = "?"
		args[i] = id
	}

	query := fmt.Sprintf(
		`SELECT id, group_no, guide_name, guide_phone, route_name,
		departure_date, return_date, tourist_count, status,
		expiry_status, due_date, current_stage, created_by,
		created_at, updated_at
		FROM guide_dispatches WHERE id IN (%s)`, strings.Join(placeholders, ","),
	)

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dispatches []model.GuideDispatch
	for rows.Next() {
		var d model.GuideDispatch
		if err := rows.Scan(
			&d.ID, &d.GroupNo, &d.GuideName, &d.GuidePhone, &d.RouteName,
			&d.DepartureDate, &d.ReturnDate, &d.TouristCount, &d.Status,
			&d.ExpiryStatus, &d.DueDate, &d.CurrentStage, &d.CreatedBy,
			&d.CreatedAt, &d.UpdatedAt,
		); err != nil {
			return nil, err
		}
		dispatches = append(dispatches, d)
	}

	return dispatches, nil
}
