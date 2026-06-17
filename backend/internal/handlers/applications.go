package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"library-il-system/internal/db"
	"library-il-system/internal/middleware"
	"library-il-system/internal/models"

	"github.com/labstack/echo/v4"
)

func scanApplication(row *sql.Row) (*models.Application, error) {
	var app models.Application
	var createdByName, supervisorName, reviewerName sql.NullString
	var supervisorID, reviewerID sql.NullInt64
	var submittedAt, approvedAt, receivedAt, reviewedAt, archivedAt sql.NullTime
	var exceptionReason, correctionNote, reviewNote, actualReturnDate sql.NullString
	var isOverdue, isMonthlyBatch int

	err := row.Scan(
		&app.ID, &app.ApplicationNo, &app.Title, &app.BorrowerLibrary, &app.LenderLibrary,
		&app.BookTitle, &app.BookAuthor, &app.ISBN, &app.Status,
		&exceptionReason, &correctionNote, &reviewNote,
		&app.CreatedBy, &createdByName,
		&supervisorID, &supervisorName,
		&reviewerID, &reviewerName,
		&app.ExpectedReturnDate, &actualReturnDate,
		&isOverdue, &isMonthlyBatch,
		&app.CreatedAt, &app.UpdatedAt,
		&submittedAt, &approvedAt, &receivedAt, &reviewedAt, &archivedAt,
	)
	if err != nil {
		return nil, err
	}

	app.CreatedByName = createdByName.String
	app.SupervisorName = supervisorName.String
	app.ReviewerName = reviewerName.String
	if supervisorID.Valid {
		app.SupervisorID = supervisorID.Int64
	}
	if reviewerID.Valid {
		app.ReviewerID = reviewerID.Int64
	}
	app.ExceptionReason = exceptionReason.String
	app.CorrectionNote = correctionNote.String
	app.ReviewNote = reviewNote.String
	app.ActualReturnDate = actualReturnDate.String
	app.IsOverdue = isOverdue == 1
	app.IsMonthlyBatch = isMonthlyBatch == 1
	if submittedAt.Valid {
		app.SubmittedAt = &submittedAt.Time
	}
	if approvedAt.Valid {
		app.ApprovedAt = &approvedAt.Time
	}
	if receivedAt.Valid {
		app.ReceivedAt = &receivedAt.Time
	}
	if reviewedAt.Valid {
		app.ReviewedAt = &reviewedAt.Time
	}
	if archivedAt.Valid {
		app.ArchivedAt = &archivedAt.Time
	}

	return &app, nil
}

func ListApplications(c echo.Context) error {
	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	monthly := c.QueryParam("monthly")
	userRole := middleware.GetUserRole(c)
	userID := middleware.GetUserID(c)

	baseQuery := `
		SELECT a.id, a.application_no, a.title, a.borrower_library, a.lender_library,
		       a.book_title, a.book_author, a.isbn, a.status,
		       a.exception_reason, a.correction_note, a.review_note,
		       a.created_by, uc.name as created_by_name,
		       a.supervisor_id, us.name as supervisor_name,
		       a.reviewer_id, ur.name as reviewer_name,
		       a.expected_return_date, a.actual_return_date,
		       a.is_overdue, a.is_monthly_batch,
		       a.created_at, a.updated_at,
		       a.submitted_at, a.approved_at, a.received_at, a.reviewed_at, a.archived_at
		FROM applications a
		LEFT JOIN users uc ON a.created_by = uc.id
		LEFT JOIN users us ON a.supervisor_id = us.id
		LEFT JOIN users ur ON a.reviewer_id = ur.id
		WHERE 1=1
	`
	params := []interface{}{}

	if status != "" && status != "all" {
		baseQuery += " AND a.status = ?"
		params = append(params, status)
	}

	if keyword != "" {
		baseQuery += " AND (a.application_no LIKE ? OR a.title LIKE ? OR a.book_title LIKE ? OR a.borrower_library LIKE ?)"
		kw := "%" + keyword + "%"
		params = append(params, kw, kw, kw, kw)
	}

	if monthly == "1" {
		baseQuery += " AND a.is_monthly_batch = 1"
	}

	if userRole == "registrar" {
		baseQuery += " AND a.created_by = ?"
		params = append(params, userID)
	}

	baseQuery += " ORDER BY a.created_at DESC"

	rows, err := db.GetDB().Query(baseQuery, params...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败: " + err.Error()})
	}
	defer rows.Close()

	applications := []*models.Application{}
	for rows.Next() {
		var app models.Application
		var createdByName, supervisorName, reviewerName sql.NullString
		var supervisorID, reviewerID sql.NullInt64
		var submittedAt, approvedAt, receivedAt, reviewedAt, archivedAt sql.NullTime
		var exceptionReason, correctionNote, reviewNote, actualReturnDate sql.NullString
		var isOverdue, isMonthlyBatch int

		err := rows.Scan(
			&app.ID, &app.ApplicationNo, &app.Title, &app.BorrowerLibrary, &app.LenderLibrary,
			&app.BookTitle, &app.BookAuthor, &app.ISBN, &app.Status,
			&exceptionReason, &correctionNote, &reviewNote,
			&app.CreatedBy, &createdByName,
			&supervisorID, &supervisorName,
			&reviewerID, &reviewerName,
			&app.ExpectedReturnDate, &actualReturnDate,
			&isOverdue, &isMonthlyBatch,
			&app.CreatedAt, &app.UpdatedAt,
			&submittedAt, &approvedAt, &receivedAt, &reviewedAt, &archivedAt,
		)
		if err != nil {
			continue
		}

		app.CreatedByName = createdByName.String
		app.SupervisorName = supervisorName.String
		app.ReviewerName = reviewerName.String
		if supervisorID.Valid {
			app.SupervisorID = supervisorID.Int64
		}
		if reviewerID.Valid {
			app.ReviewerID = reviewerID.Int64
		}
		app.ExceptionReason = exceptionReason.String
		app.CorrectionNote = correctionNote.String
		app.ReviewNote = reviewNote.String
		app.ActualReturnDate = actualReturnDate.String
		app.IsOverdue = isOverdue == 1
		app.IsMonthlyBatch = isMonthlyBatch == 1
		if submittedAt.Valid {
			app.SubmittedAt = &submittedAt.Time
		}
		if approvedAt.Valid {
			app.ApprovedAt = &approvedAt.Time
		}
		if receivedAt.Valid {
			app.ReceivedAt = &receivedAt.Time
		}
		if reviewedAt.Valid {
			app.ReviewedAt = &reviewedAt.Time
		}
		if archivedAt.Valid {
			app.ArchivedAt = &archivedAt.Time
		}

		applications = append(applications, &app)
	}

	return c.JSON(http.StatusOK, applications)
}

func GetApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	row := db.GetDB().QueryRow(`
		SELECT a.id, a.application_no, a.title, a.borrower_library, a.lender_library,
		       a.book_title, a.book_author, a.isbn, a.status,
		       a.exception_reason, a.correction_note, a.review_note,
		       a.created_by, uc.name as created_by_name,
		       a.supervisor_id, us.name as supervisor_name,
		       a.reviewer_id, ur.name as reviewer_name,
		       a.expected_return_date, a.actual_return_date,
		       a.is_overdue, a.is_monthly_batch,
		       a.created_at, a.updated_at,
		       a.submitted_at, a.approved_at, a.received_at, a.reviewed_at, a.archived_at
		FROM applications a
		LEFT JOIN users uc ON a.created_by = uc.id
		LEFT JOIN users us ON a.supervisor_id = us.id
		LEFT JOIN users ur ON a.reviewer_id = ur.id
		WHERE a.id = ?
	`, id)

	app, err := scanApplication(row)
	if err == sql.ErrNoRows {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "申请不存在"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	return c.JSON(http.StatusOK, app)
}

func CreateApplication(c echo.Context) error {
	var req models.CreateApplicationRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)

	appNo := generateAppNo()

	result, err := db.GetDB().Exec(`
		INSERT INTO applications (
			application_no, title, borrower_library, lender_library,
			book_title, book_author, isbn, status, created_by,
			expected_return_date, is_monthly_batch, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, 1, ?, ?)
	`,
		appNo, req.Title, req.BorrowerLibrary, req.LenderLibrary,
		req.BookTitle, req.BookAuthor, req.ISBN,
		userID, req.ExpectedReturnDate,
		time.Now(), time.Now(),
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建失败: " + err.Error()})
	}

	id, _ := result.LastInsertId()

	addProcessRecord(id, userID, userName, "create", "", "draft", "创建互借申请")

	row := db.GetDB().QueryRow(`
		SELECT a.id, a.application_no, a.title, a.borrower_library, a.lender_library,
		       a.book_title, a.book_author, a.isbn, a.status,
		       a.exception_reason, a.correction_note, a.review_note,
		       a.created_by, uc.name as created_by_name,
		       a.supervisor_id, us.name as supervisor_name,
		       a.reviewer_id, ur.name as reviewer_name,
		       a.expected_return_date, a.actual_return_date,
		       a.is_overdue, a.is_monthly_batch,
		       a.created_at, a.updated_at,
		       a.submitted_at, a.approved_at, a.received_at, a.reviewed_at, a.archived_at
		FROM applications a
		LEFT JOIN users uc ON a.created_by = uc.id
		LEFT JOIN users us ON a.supervisor_id = us.id
		LEFT JOIN users ur ON a.reviewer_id = ur.id
		WHERE a.id = ?
	`, id)

	app, _ := scanApplication(row)
	return c.JSON(http.StatusCreated, app)
}

func UpdateApplication(c echo.Context) error {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)

	var req models.UpdateApplicationRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var currentStatus string
	db.GetDB().QueryRow("SELECT status FROM applications WHERE id = ?", id).Scan(&currentStatus)

	if currentStatus != "draft" && currentStatus != "correction" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "当前状态不允许修改"})
	}

	_, err := db.GetDB().Exec(`
		UPDATE applications SET
			title = ?, borrower_library = ?, lender_library = ?,
			book_title = ?, book_author = ?, isbn = ?,
			expected_return_date = ?, updated_at = ?
		WHERE id = ?
	`,
		req.Title, req.BorrowerLibrary, req.LenderLibrary,
		req.BookTitle, req.BookAuthor, req.ISBN,
		req.ExpectedReturnDate, time.Now(), id,
	)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "更新失败"})
	}

	userID := middleware.GetUserID(c)
	userName := middleware.GetUserName(c)
	addProcessRecord(id, userID, userName, "update", currentStatus, currentStatus, "修改申请信息")

	return GetApplication(c)
}

func generateAppNo() string {
	now := time.Now()
	year := now.Year()
	var count int
	db.GetDB().QueryRow(
		"SELECT COUNT(*) FROM applications WHERE strftime('%Y', created_at) = ?",
		fmt.Sprintf("%d", year),
	).Scan(&count)
	return fmt.Sprintf("IL-%d-%04d", year, count+1)
}
