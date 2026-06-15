package main

import (
	"log"

	"gas-application-system/db"
	"gas-application-system/handlers"
	"gas-application-system/middleware"

	"github.com/labstack/echo/v4"
)

func main() {
	if err := db.InitDB("gas_system.db"); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer db.CloseDB()

	db.SeedData()

	e := echo.New()
	e.Use(middleware.CORS())

	api := e.Group("/api")
	api.POST("/auth/login", handlers.Login)

	auth := api.Group("")
	auth.Use(middleware.Auth())

	auth.GET("/applications", handlers.ListApplications)
	auth.GET("/applications/:id", handlers.GetApplication)
	auth.POST("/applications", handlers.CreateApplication)
	auth.PUT("/applications/:id/process", handlers.ProcessApplication)
	auth.POST("/applications/:id/return", handlers.ReturnApplication)
	auth.POST("/applications/:id/resubmit", handlers.ResubmitApplication)
	auth.GET("/applications/:id/evidence", handlers.GetEvidence)
	auth.POST("/applications/:id/attachments", handlers.AddAttachment)
	auth.POST("/applications/:id/audit-notes", handlers.AddAuditNote)

	auth.GET("/stats", handlers.GetStats)
	auth.POST("/batch/process", handlers.BatchProcess)
	auth.GET("/warnings", handlers.GetWarnings)
	auth.GET("/exceptions", handlers.GetExceptions)

	log.Println("Server starting on :8009")
	e.Logger.Fatal(e.Start(":8009"))
}
