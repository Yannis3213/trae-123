package main

import (
	"log"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"

	"insurance-backend/config"
	"insurance-backend/handlers"
	"insurance-backend/middleware"
	"insurance-backend/models"
	"insurance-backend/seed"
)

func main() {
	db, err := gorm.Open(sqlite.Open("insurance.db"), &gorm.Config{})
	if err != nil {
		log.Fatalf("打开数据库失败: %v", err)
	}

	err = db.AutoMigrate(
		&models.User{},
		&models.RenewalTask{},
		&models.Attachment{},
		&models.ProcessingRecord{},
		&models.AuditNote{},
		&models.ExceptionLog{},
		&models.BatchImport{},
	)
	if err != nil {
		log.Fatalf("数据库迁移失败: %v", err)
	}
	log.Println("[DB] AutoMigrate 完成")

	seed.SeedData(db)

	r := gin.Default()

	r.Use(middleware.CORSMiddleware())
	log.Printf("[CORS] 允许 Origin: %s", config.FrontendOrigin)

	authH := handlers.NewAuthHandler(db)
	taskH := handlers.NewTaskHandler(db)

	public := r.Group("/api")
	{
		public.POST("/auth/login", authH.Login)
	}

	protected := r.Group("/api")
	protected.Use(middleware.AuthMiddleware())
	{
		protected.GET("/auth/me", authH.Me)

		tasks := protected.Group("/tasks")
		{
			tasks.GET("", taskH.ListTasks)
			tasks.GET("/stats", taskH.GetTaskStats)
			tasks.GET("/:id", taskH.GetTaskByID)
			tasks.POST("", middleware.RequireRole(config.RoleManager), taskH.CreateTask)
			tasks.POST("/:id/submit", middleware.RequireRole(config.RoleManager), taskH.SubmitTask)
			tasks.PUT("/:id/verify", middleware.RequireRole(config.RoleUnderwriter), taskH.VerifyTask)
			tasks.PUT("/:id/start-verify", middleware.RequireRole(config.RoleUnderwriter), taskH.StartVerifyTask)
			tasks.PUT("/:id/archive", middleware.RequireRole(config.RoleAuditor), taskH.ArchiveTask)
			tasks.PUT("/:id/resubmit", middleware.RequireRole(config.RoleManager), taskH.ResubmitTask)
			tasks.POST("/:id/notes", middleware.RequireRole(config.RoleAuditor), taskH.AddNote)
			tasks.POST("/:id/attachments", taskH.AddAttachment)
			tasks.POST("/batch", taskH.BatchProcess)
		}

		batches := protected.Group("/batches")
		{
			batches.GET("", taskH.ListBatches)
			batches.POST("", middleware.RequireRole(config.RoleManager, config.RoleAuditor), taskH.CreateBatch)
		}
	}

	log.Printf("[SERVER] 保险续保任务后端启动于 %s", config.BackendPort)
	if err := r.Run(config.BackendPort); err != nil {
		log.Fatalf("启动服务失败: %v", err)
	}
}
