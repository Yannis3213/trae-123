package main

import (
	"database/sql"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

func MemberRoutes(r *gin.RouterGroup) {
	members := r.Group("/members")
	members.Use(authMiddleware)
	{
		members.GET("", listMembersHandler)
		members.GET("/:id", getMemberHandler)
		members.POST("", createMemberHandler)
	}
}

func listMembersHandler(c *gin.Context) {
	keyword := c.Query("keyword")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "50"))
	clinic := c.Query("clinic")

	query := "SELECT id, member_no, name, phone, gender, age, clinic, balance, created_at FROM members WHERE 1=1"
	countQuery := "SELECT COUNT(*) FROM members WHERE 1=1"
	var args []interface{}

	if keyword != "" {
		query += " AND (member_no LIKE ? OR name LIKE ? OR phone LIKE ?)"
		countQuery += " AND (member_no LIKE ? OR name LIKE ? OR phone LIKE ?)"
		kw := "%" + keyword + "%"
		for i := 0; i < 3; i++ {
			args = append(args, kw)
		}
	}
	if clinic != "" && clinic != "全部" {
		query += " AND clinic = ?"
		countQuery += " AND clinic = ?"
		args = append(args, clinic)
	}

	var total int
	DB.QueryRow(countQuery, args...).Scan(&total)

	offset := (page - 1) * pageSize
	query += " ORDER BY id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	list := []gin.H{}
	for rows.Next() {
		var (
			id        int64
			memberNo  string
			name      string
			phone     sql.NullString
			gender    sql.NullString
			age       sql.NullInt64
			clinicVal string
			balance   float64
			createdAt string
		)
		rows.Scan(&id, &memberNo, &name, &phone, &gender, &age, &clinicVal, &balance, &createdAt)
		list = append(list, gin.H{
			"id":        id,
			"memberNo":  memberNo,
			"name":      name,
			"phone":     phone.String,
			"gender":    gender.String,
			"age":       age.Int64,
			"clinic":    clinicVal,
			"balance":   balance,
			"createdAt": formatTime(createdAt),
		})
	}
	c.JSON(http.StatusOK, gin.H{"list": list, "total": total, "page": page, "pageSize": pageSize})
}

func getMemberHandler(c *gin.Context) {
	id := c.Param("id")

	row := DB.QueryRow("SELECT id, member_no, name, phone, gender, age, clinic, balance, created_at FROM members WHERE id = ?", id)
	var (
		memberID  int64
		memberNo  string
		name      string
		phone     sql.NullString
		gender    sql.NullString
		age       sql.NullInt64
		clinicVal string
		balance   float64
		createdAt string
	)
	err := row.Scan(&memberID, &memberNo, &name, &phone, &gender, &age, &clinicVal, &balance, &createdAt)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "会员不存在"})
		return
	}

	orderCount := 0
	DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE member_id = ?", memberID).Scan(&orderCount)
	totalAmount := 0.0
	DB.QueryRow("SELECT COALESCE(SUM(amount),0) FROM service_orders WHERE member_id = ?", memberID).Scan(&totalAmount)

	c.JSON(http.StatusOK, gin.H{
		"member": gin.H{
			"id":        memberID,
			"memberNo":  memberNo,
			"name":      name,
			"phone":     phone.String,
			"gender":    gender.String,
			"age":       age.Int64,
			"clinic":    clinicVal,
			"balance":   balance,
			"createdAt": formatTime(createdAt),
		},
		"stats": gin.H{
			"orderCount":  orderCount,
			"totalAmount": totalAmount,
		},
	})
}

func createMemberHandler(c *gin.Context) {
	var req struct {
		MemberNo string  `json:"memberNo"`
		Name     string  `json:"name"`
		Phone    string  `json:"phone"`
		Gender   string  `json:"gender"`
		Age      int     `json:"age"`
		Clinic   string  `json:"clinic"`
		Balance  float64 `json:"balance"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if req.MemberNo == "" || req.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "会员编号和姓名必填"})
		return
	}

	result, err := DB.Exec(`
		INSERT INTO members (member_no, name, phone, gender, age, clinic, balance)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, req.MemberNo, req.Name, req.Phone, req.Gender, req.Age, req.Clinic, req.Balance)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "会员编号已存在或数据库错误: " + err.Error()})
		return
	}
	id, _ := result.LastInsertId()
	c.JSON(http.StatusOK, gin.H{"message": "创建成功", "id": id, "memberNo": req.MemberNo})
}
