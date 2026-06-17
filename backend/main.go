package main

import (
	"log"

	"library-il-system/internal/db"
	"library-il-system/internal/handlers"
	"library-il-system/internal/middleware"

	"github.com/labstack/echo/v4"
)

func main() {
	if err := db.InitDB("./library.db"); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer db.Close()

	if err := db.SeedDemoData(); err != nil {
		log.Fatalf("Failed to seed demo data: %v", err)
	}

	e := echo.New()

	e.Use(middleware.CORS())

	api := e.Group("/api")

	auth := api.Group("/auth")
	auth.POST("/login", handlers.Login)
	auth.GET("/me", handlers.GetCurrentUser, middleware.AuthRequired())

	users := api.Group("/users", middleware.AuthRequired())
	users.GET("", handlers.ListUsers)

	applications := api.Group("/applications", middleware.AuthRequired())
	applications.GET("", handlers.ListApplications)
	applications.GET("/:id", handlers.GetApplication)
	applications.POST("", handlers.CreateApplication, middleware.RequireRole("registrar"))
	applications.PUT("/:id", handlers.UpdateApplication, middleware.RequireRole("registrar", "supervisor"))

	review := applications.Group("/:id", middleware.AuthRequired())
	review.POST("/submit", handlers.SubmitApplication, middleware.RequireRole("registrar"))
	review.POST("/return-for-correction", handlers.ReturnForCorrection, middleware.RequireRole("supervisor", "reviewer"))
	review.POST("/approve", handlers.ApproveApplication, middleware.RequireRole("supervisor"))
	review.POST("/receive", handlers.ReceiveApplication, middleware.RequireRole("supervisor"))
	review.POST("/mark-exception", handlers.MarkException, middleware.RequireRole("supervisor", "reviewer"))
	review.POST("/review", handlers.ReviewApplication, middleware.RequireRole("reviewer"))
	review.POST("/archive", handlers.ArchiveApplication, middleware.RequireRole("reviewer"))
	review.POST("/update-exception", handlers.UpdateExceptionReason, middleware.RequireRole("supervisor", "reviewer"))

	applications.POST("/batch-process", handlers.BatchProcess, middleware.RequireRole("supervisor", "reviewer"))

	records := applications.Group("/:id/records", middleware.AuthRequired())
	records.GET("", handlers.ListRecords)
	records.POST("", handlers.AddRecord)

	attachments := applications.Group("/:id/attachments", middleware.AuthRequired())
	attachments.GET("", handlers.ListAttachments)
	attachments.POST("", handlers.UploadAttachment)

	audit := applications.Group("/:id/audit", middleware.AuthRequired())
	audit.GET("", handlers.ListAuditNotes)
	audit.POST("", handlers.AddAuditNote)

	e.Logger.Fatal(e.Start(":8009"))
}
