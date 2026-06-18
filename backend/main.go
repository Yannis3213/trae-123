package main

import (
	"log"
	"os"
	"path/filepath"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"gov-complaint/internal/database"
	"gov-complaint/internal/handlers"
)

func main() {
	backendPort := "8005"
	if p := os.Getenv("BACKEND_PORT"); p != "" {
		backendPort = p
	}
	frontendOrigin := "http://localhost:3005"
	if o := os.Getenv("FRONTEND_ORIGIN"); o != "" {
		frontendOrigin = o
	}

	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		wd, _ := os.Getwd()
		dbPath = filepath.Join(wd, "data", "gov_complaint.db")
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("数据库初始化失败: %v", err)
	}
	defer database.CloseDB()

	gin.SetMode(gin.ReleaseMode)
	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{frontendOrigin, "http://localhost:3005", "http://127.0.0.1:3005"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Requested-With"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * 3600,
	}))

	r.Use(handlers.AuthMiddleware())

	api := r.Group("/api")
	{
		api.POST("/login", handlers.Login)
		api.GET("/stats", handlers.GetStats)
		api.GET("/complaints", handlers.GetComplaintList)
		api.GET("/complaints/:id", handlers.GetComplaintDetail)
		api.GET("/complaints/:id/transitions", handlers.GetAvailableTransitionsAPI)
		api.PATCH("/complaints/:id/status", handlers.UpdateComplaintStatus)
		api.POST("/complaints/import", handlers.BatchImport)
		api.GET("/batches", handlers.GetBatchList)
		api.GET("/departments", handlers.GetDepartments)
	}

	log.Println("========================================")
	log.Println("  政务服务大厅 - 批量导入后校验政务投诉单系统")
	log.Println("========================================")
	log.Printf("  后端地址: http://localhost:%s", backendPort)
	log.Printf("  前端地址: %s", frontendOrigin)
	log.Printf("  数据库:   %s", dbPath)
	log.Println("========================================")
	log.Println("  演示账号:")
	log.Println("   clerk01    / clerk01    （窗口受理员 - 张敏）")
	log.Println("   approval01 / approval01 （审批科员 - 李刚）")
	log.Println("   leader01   / leader01   （大厅负责人 - 王建国）")
	log.Println("   admin      / admin      （系统管理员）")
	log.Println("========================================")
	log.Println("  异常入口演示:")
	log.Println("   - 列表页筛选'异常'状态查看4类异常案例")
	log.Println("   - 投诉单详情页'异常原因'标签页查看详情")
	log.Println("   - 批量导入接口重复提交演示重复+差异拦截")
	log.Println("========================================")

	if err := r.Run(":" + backendPort); err != nil {
		log.Fatalf("启动后端服务失败: %v", err)
	}
}
