package main

import (
	"log"
	"net/http"

	"github.com/labstack/echo/v4"
	"hr-transfer-system/internal/database"
	"hr-transfer-system/internal/handlers"
	"hr-transfer-system/internal/middleware"
)

const (
	BackendPort  = ":8105"
	FrontendURL  = "http://localhost:3105"
)

func main() {
	if err := database.InitDB("./data/app.db"); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.CloseDB()

	e := echo.New()

	e.Use(middleware.CORS(FrontendURL))
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.RoleContext())

	e.GET("/api/health", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]interface{}{
			"status": "ok",
			"port":   BackendPort,
		})
	})

	api := e.Group("/api")
	{
		transfer := api.Group("/transfers")
		{
			transfer.GET("", handlers.ListTransfers)
			transfer.GET("/:id", handlers.GetTransfer)
			transfer.POST("", handlers.CreateTransfer)
			transfer.PUT("/:id", handlers.UpdateTransfer)
			transfer.POST("/:id/process", handlers.ProcessTransfer)
			transfer.POST("/:id/return", handlers.ReturnTransfer)
			transfer.GET("/:id/audit", handlers.GetTransferAudit)
			transfer.POST("/:id/audit-note", handlers.AddAuditNote)
			transfer.POST("/:id/attachments", handlers.AddAttachment)
		}

		batch := api.Group("/batch")
		{
			batch.POST("/import", handlers.BatchImport)
			batch.POST("/process", handlers.BatchProcess)
			batch.GET("/list", handlers.ListBatches)
			batch.GET("/results/:batchId", handlers.GetBatchResults)
			batch.POST("/retry", handlers.BatchRetry)
			batch.GET("/audit/:batchId", handlers.GetBatchAudit)
		}

		api.GET("/statistics", handlers.GetStatistics)
		api.POST("/ledger/check", handlers.CheckLedger)
	}

	log.Printf("Backend server starting on port %s", BackendPort)
	log.Printf("CORS whitelist: %s", FrontendURL)
	if err := e.Start(BackendPort); err != nil && err != http.ErrServerClosed {
		log.Fatalf("Server failed to start: %v", err)
	}
}
