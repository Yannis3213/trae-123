package main

import (
	"database/sql"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type UserInfo struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
	RealName string `json:"realName"`
	Role     string `json:"role"`
	Clinic   string `json:"clinic"`
	Token    string `json:"token"`
}

var roleMap = map[string]string{
	"admin":          "系统管理员",
	"clinic_manager": "门店经理",
	"finance":        "财务",
	"nurse":          "导诊护士",
	"auditor":        "审计员",
}

var sessions = make(map[string]*UserInfo)

func AuthRoutes(r *gin.RouterGroup) {
	auth := r.Group("/auth")
	{
		auth.POST("/login", loginHandler)
		auth.POST("/logout", logoutHandler)
		auth.GET("/me", authMiddleware, currentUserHandler)
		auth.GET("/roles", getRolesHandler)
		auth.GET("/users", authMiddleware, getUsersHandler)
	}
}

func loginHandler(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式错误"})
		return
	}

	var (
		id        int64
		username  string
		password  string
		realName  string
		role      string
		clinic    string
	)

	err := DB.QueryRow(
		"SELECT id, username, password, real_name, role, clinic FROM users WHERE username = ?",
		req.Username,
	).Scan(&id, &username, &password, &realName, &role, &clinic)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "用户名或密码错误", "code": "INVALID_CREDENTIALS"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "数据库错误"})
		return
	}

	err = bcrypt.CompareHashAndPassword([]byte(password), []byte(req.Password))
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "用户名或密码错误", "code": "INVALID_CREDENTIALS"})
		return
	}

	token := uuid.New().String()
	user := &UserInfo{
		ID:       id,
		Username: username,
		RealName: realName,
		Role:     role,
		Clinic:   clinic,
		Token:    token,
	}
	sessions[token] = user

	c.JSON(http.StatusOK, gin.H{
		"message": "登录成功",
		"user":    user,
		"roleLabel": roleMap[role],
	})
}

func logoutHandler(c *gin.Context) {
	token := c.GetHeader("Authorization")
	if len(token) > 7 && token[:7] == "Bearer " {
		token = token[7:]
	}
	delete(sessions, token)
	c.JSON(http.StatusOK, gin.H{"message": "已退出登录"})
}

func authMiddleware(c *gin.Context) {
	token := c.GetHeader("Authorization")
	if len(token) > 7 && token[:7] == "Bearer " {
		token = token[7:]
	}
	user, exists := sessions[token]
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录或登录已过期", "code": "UNAUTHORIZED"})
		c.Abort()
		return
	}
	c.Set("user", user)
	c.Next()
}

func currentUserHandler(c *gin.Context) {
	user, _ := c.Get("user")
	c.JSON(http.StatusOK, user)
}

func getRolesHandler(c *gin.Context) {
	roles := []gin.H{
		{"key": "admin", "label": "系统管理员", "permissions": []string{"全部权限", "批量导入", "审计", "推进状态"}},
		{"key": "clinic_manager", "label": "门店经理", "permissions": []string{"门店审批", "分配责任人", "批量推进"}},
		{"key": "finance", "label": "财务", "permissions": []string{"金额核验", "储值/消费对账"}},
		{"key": "nurse", "label": "导诊护士", "permissions": []string{"会员核验", "录入服务信息", "回访记录"}},
		{"key": "auditor", "label": "审计员", "permissions": []string{"全流程审计", "冲突判定", "备注审计"}},
	}
	c.JSON(http.StatusOK, roles)
}

func getUsersHandler(c *gin.Context) {
	role := c.Query("role")
	clinic := c.Query("clinic")

	query := "SELECT id, username, real_name, role, clinic, created_at FROM users WHERE 1=1"
	var args []interface{}
	if role != "" {
		query += " AND role = ?"
		args = append(args, role)
	}
	if clinic != "" {
		query += " AND clinic LIKE ?"
		args = append(args, "%"+clinic+"%")
	}

	rows, err := DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	users := []gin.H{}
	for rows.Next() {
		var (
			id        int64
			username  string
			realName  string
			role      string
			clinic    string
			createdAt time.Time
		)
		rows.Scan(&id, &username, &realName, &role, &clinic, &createdAt)
		users = append(users, gin.H{
			"id":        id,
			"username":  username,
			"realName":  realName,
			"role":      role,
			"roleLabel": roleMap[role],
			"clinic":    clinic,
			"createdAt": createdAt.Format("2006-01-02 15:04:05"),
		})
	}
	c.JSON(http.StatusOK, users)
}
