package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
)

func main() {
	dbPath := filepath.Join(".", "data", "pr_confirmation.db")
	os.MkdirAll(filepath.Dir(dbPath), 0755)

	if err := InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer DB.Close()

	r := gin.Default()

	r.Use(CORSMiddleware())

	r.Static("/uploads", "./uploads")

	r.POST("/api/login", LoginHandler)

	api := r.Group("/api")
	api.Use(AuthMiddleware())
	{
		api.GET("/confirmation-forms", ListConfirmationForms)
		api.POST("/confirmation-forms", CreateConfirmationForm)
		api.GET("/confirmation-forms/:id", GetConfirmationForm)
		api.PUT("/confirmation-forms/:id/rectify", RequireRole("registrar"), RectifyForm)
		api.PUT("/confirmation-forms/:id/process", RequireRole("supervisor"), ProcessForm)
		api.PUT("/confirmation-forms/:id/review", RequireRole("reviewer"), ReviewForm)
		api.POST("/confirmation-forms/:id/evidence", UploadEvidence)
		api.GET("/confirmation-forms/:id/evidence", GetEvidence)
		api.GET("/confirmation-forms/:id/audit-trails", GetFormAuditTrails)

		api.POST("/batch-imports", CreateBatchImport)
		api.GET("/batch-imports", ListBatchImports)
		api.GET("/batch-imports/:batchId", GetBatchImport)
		api.POST("/batch-imports/:batchId/advance", AdvanceBatch)

		api.GET("/audit-trails", ListAuditTrails)
		api.GET("/stats", GetStats)
	}

	log.Println("Server starting on :8002")
	if err := r.Run(":8002"); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}

func CORSMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		allowedOrigin := "http://localhost:3002"

		if origin == allowedOrigin {
			c.Header("Access-Control-Allow-Origin", allowedOrigin)
			c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Max-Age", "86400")
		}

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}
