package handlers

import (
	"database/sql"

	"github.com/gofiber/fiber/v2"
	"k12-service-order/internal/database"
	"k12-service-order/internal/models"
)

func GetStudents(c *fiber.Ctx) error {
	name := c.Query("name")
	keyword := c.Query("keyword")

	query := `SELECT id, name, student_no, grade, phone, parent_name, created_at FROM students WHERE 1=1`
	var args []interface{}

	if name != "" {
		query += " AND name LIKE ?"
		args = append(args, "%"+name+"%")
	}

	if keyword != "" {
		query += " AND (name LIKE ? OR student_no LIKE ? OR parent_name LIKE ?)"
		args = append(args, "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	query += " ORDER BY id"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}
	defer rows.Close()

	var students []models.Student
	for rows.Next() {
		var s models.Student
		err := rows.Scan(&s.ID, &s.Name, &s.StudentNo, &s.Grade, &s.Phone, &s.ParentName, &s.CreatedAt)
		if err != nil {
			continue
		}
		students = append(students, s)
	}

	return c.JSON(students)
}

func GetStudentByID(c *fiber.Ctx) error {
	id := c.Params("id")

	var s models.Student
	err := database.DB.QueryRow(
		"SELECT id, name, student_no, grade, phone, parent_name, created_at FROM students WHERE id = ?",
		id,
	).Scan(&s.ID, &s.Name, &s.StudentNo, &s.Grade, &s.Phone, &s.ParentName, &s.CreatedAt)

	if err == sql.ErrNoRows {
		return c.Status(404).JSON(fiber.Map{"error": "学员不存在"})
	}
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}

	return c.JSON(s)
}

func GetCourseSchedules(c *fiber.Ctx) error {
	studentID := c.Query("student_id")

	query := `SELECT cs.id, cs.course_name, cs.student_id, s.name as student_name,
		cs.teacher, cs.class_time, cs.classroom, cs.status, cs.created_at
		FROM course_schedules cs
		LEFT JOIN students s ON cs.student_id = s.id
		WHERE 1=1`
	var args []interface{}

	if studentID != "" {
		query += " AND cs.student_id = ?"
		args = append(args, studentID)
	}

	query += " ORDER BY cs.id"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}
	defer rows.Close()

	var schedules []models.CourseSchedule
	for rows.Next() {
		var s models.CourseSchedule
		var studentName sql.NullString
		err := rows.Scan(&s.ID, &s.CourseName, &s.StudentID, &studentName,
			&s.Teacher, &s.ClassTime, &s.Classroom, &s.Status, &s.CreatedAt)
		if err != nil {
			continue
		}
		if studentName.Valid {
			s.StudentName = studentName.String
		}
		schedules = append(schedules, s)
	}

	return c.JSON(schedules)
}

func GetAfterClassFeedbacks(c *fiber.Ctx) error {
	studentID := c.Query("student_id")
	verifyStatus := c.Query("verify_status")

	query := `SELECT af.id, af.schedule_id, af.student_id, s.name as student_name,
		cs.course_name, af.content, af.verify_status, af.verified_by, af.verified_at, af.created_at
		FROM after_class_feedbacks af
		LEFT JOIN students s ON af.student_id = s.id
		LEFT JOIN course_schedules cs ON af.schedule_id = cs.id
		WHERE 1=1`
	var args []interface{}

	if studentID != "" {
		query += " AND af.student_id = ?"
		args = append(args, studentID)
	}

	if verifyStatus != "" {
		query += " AND af.verify_status = ?"
		args = append(args, verifyStatus)
	}

	query += " ORDER BY af.id DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}
	defer rows.Close()

	var feedbacks []models.AfterClassFeedback
	for rows.Next() {
		var f models.AfterClassFeedback
		var studentName sql.NullString
		var courseName sql.NullString
		var verifiedBy sql.NullInt64
		var verifiedAt sql.NullTime
		err := rows.Scan(&f.ID, &f.ScheduleID, &f.StudentID, &studentName,
			&courseName, &f.Content, &f.VerifyStatus, &verifiedBy, &verifiedAt, &f.CreatedAt)
		if err != nil {
			continue
		}
		if studentName.Valid {
			f.StudentName = studentName.String
		}
		if courseName.Valid {
			f.CourseName = courseName.String
		}
		if verifiedBy.Valid {
			f.VerifiedBy = verifiedBy.Int64
		}
		if verifiedAt.Valid {
			f.VerifiedAt = verifiedAt.Time
		}
		feedbacks = append(feedbacks, f)
	}

	return c.JSON(feedbacks)
}
