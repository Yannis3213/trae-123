package routes

import (
	"after-sales-backend/handlers"
	"after-sales-backend/middleware"

	"github.com/labstack/echo/v4"
)

func Register(e *echo.Echo) {
	api := e.Group("/api")

	auth := api.Group("/auth")
	auth.POST("/login", handlers.Login)
	auth.GET("/demo-users", handlers.GetDemoUsers)

	orders := api.Group("/orders")
	orders.Use(middleware.AuthMiddleware)
	orders.GET("", handlers.ListOrders)
	orders.GET("/stats", handlers.GetOrderStats)
	orders.POST("", handlers.CreateOrder)
	orders.GET("/:id", handlers.GetOrderDetail)
	orders.POST("/:id/accept", handlers.AcceptOrder)
	orders.POST("/:id/process", handlers.ProcessOrder)
	orders.POST("/:id/review", handlers.ReviewOrder)
	orders.POST("/:id/correct", handlers.CorrectOrder)

	importGroup := api.Group("/import")
	importGroup.Use(middleware.AuthMiddleware)
	importGroup.POST("/batch", handlers.ImportBatch)
	importGroup.GET("/batches", handlers.ListImportBatches)
	importGroup.GET("/batches/:id", handlers.GetImportBatchDetail)
	importGroup.POST("/retry/:id", handlers.RetryImportBatch)

	batch := api.Group("/batch")
	batch.Use(middleware.AuthMiddleware)
	batch.POST("/process", handlers.BatchProcess)
	batch.POST("/retry/:id", handlers.RetryBatchProcess)
	batch.GET("/audit-log", handlers.GetBatchAuditLog)

	audit := api.Group("/audit")
	audit.Use(middleware.AuthMiddleware)
	audit.GET("", handlers.ListAuditNotes)
	audit.GET("/exceptions", handlers.ListExceptions)
	audit.GET("/records/:id", handlers.GetProcessRecords)
}
