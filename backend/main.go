package main

import (
	"account-review-system/internal/controller"
	"account-review-system/internal/middleware"
	"account-review-system/pkg/database"
	"log"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Printf("Warning: .env file not found: %v", err)
	}

	db, err := database.InitDB()
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	r := gin.Default()

	r.Use(middleware.CORS())
	r.Use(middleware.Logger())

	authCtrl := controller.NewAuthController(db)
	reviewCtrl := controller.NewReviewController(db)
	batchCtrl := controller.NewBatchController(db)
	auditCtrl := controller.NewAuditController(db)

	api := r.Group("/api")
	{
		api.POST("/auth/login", authCtrl.Login)

		authorized := api.Group("")
		authorized.Use(middleware.Auth())
		{
			authorized.GET("/reviews", reviewCtrl.List)
			authorized.GET("/reviews/:id", reviewCtrl.GetDetail)
			authorized.POST("/reviews", reviewCtrl.Create)
			authorized.PUT("/reviews/:id/status", reviewCtrl.UpdateStatus)
			authorized.POST("/reviews/:id/materials", reviewCtrl.SaveMaterials)
			authorized.POST("/reviews/:id/images", reviewCtrl.SaveImages)
			authorized.POST("/reviews/:id/archive", reviewCtrl.SaveArchive)
			authorized.GET("/reviews/:id/audit", reviewCtrl.GetAuditLogs)

			authorized.POST("/batch/import", batchCtrl.Import)
			authorized.GET("/batch/:id/result", batchCtrl.GetResult)

			authorized.GET("/audit/stats", auditCtrl.GetStats)
			authorized.GET("/audit/logs", auditCtrl.GetLogs)
		}
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8009"
	}

	log.Printf("Server starting on port %s...", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
