package main

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/handlers"
	"adjustment-system/middleware"
	"adjustment-system/seed"
	"log"

	"github.com/gin-gonic/gin"
)

func main() {
	database.Init()
	seed.Init()

	r := gin.Default()

	r.Use(middleware.CORSMiddleware())
	r.Static("/uploads", "./uploads")

	api := r.Group("/api")
	{
		api.POST("/auth/login", handlers.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware())
		{
			auth.GET("/dashboard/stats", handlers.GetDashboardStats)

			orders := auth.Group("/adjustment-orders")
			{
				orders.GET("", handlers.GetOrderList)
				orders.GET("/:id", handlers.GetOrderDetail)
				orders.POST("", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.CreateOrder)
				orders.PUT("/:id", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.UpdateOrder)
				orders.POST("/:id/submit", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.SubmitOrder)
				orders.POST("/:id/review", middleware.RoleMiddleware(config.RoleWarehouseSupervisor), handlers.ReviewOrder)
				orders.POST("/:id/return", middleware.RoleMiddleware(config.RoleWarehouseSupervisor, config.RoleOperationManager), handlers.ReturnOrder)
				orders.POST("/:id/resubmit", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.ResubmitOrder)
				orders.POST("/:id/recheck", middleware.RoleMiddleware(config.RoleOperationManager), handlers.RecheckOrder)
				orders.POST("/:id/archive", middleware.RoleMiddleware(config.RoleOperationManager), handlers.ArchiveOrder)
				orders.GET("/:id/audit-logs", handlers.GetAuditLogs)
				orders.GET("/:id/processing-records", handlers.GetProcessingRecords)
				orders.GET("/:id/exception-reasons", handlers.GetExceptionReasons)

				orders.GET("/:id/attachments", handlers.GetAttachments)
				orders.POST("/:id/attachments", handlers.UploadAttachment)
			}

			batch := auth.Group("/batch")
			{
				batch.POST("/import", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.BatchImport)
				batch.POST("/process", handlers.BatchProcess)
				batch.POST("/:batch_no/retry", middleware.RoleMiddleware(config.RoleWarehouseKeeper), handlers.BatchRetry)
				batch.GET("/:batch_no/results", handlers.GetBatchResults)
			}
		}
	}

	log.Printf("Server starting on port %s...", config.Port)
	if err := r.Run(":" + config.Port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
