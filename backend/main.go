package main

import (
	"log"
	"os"
	"park-investment-system/internal/database"
	"park-investment-system/internal/handlers"
	"park-investment-system/internal/middleware"
	"park-investment-system/internal/models"
	"park-investment-system/internal/seed"

	"github.com/labstack/echo/v4"
)

func main() {
	dbPath := "./data/park-investment.db"
	os.MkdirAll("./data", 0755)

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := seed.SeedData(); err != nil {
		log.Fatalf("Failed to seed data: %v", err)
	}

	e := echo.New()

	e.Use(middleware.CORS())
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	api := e.Group("/api")

	api.POST("/login", handlers.Login)

	auth := api.Group("")
	auth.Use(middleware.AuthMiddleware())

	auth.GET("/me", handlers.GetCurrentUser)
	auth.GET("/users", handlers.GetUsers)
	auth.GET("/users/commissioners", handlers.GetCommissioners)

	auth.GET("/statistics", handlers.GetStatistics)

	auth.GET("/applications", handlers.GetApplications)
	auth.POST("/applications", handlers.CreateApplication, middleware.RoleMiddleware(models.RoleCommissioner))
	auth.GET("/applications/:id", handlers.GetApplication)
	auth.PUT("/applications/:id", handlers.UpdateApplication, middleware.RoleMiddleware(models.RoleCommissioner))

	auth.GET("/applications/node/:node", handlers.GetApplicationByNode)
	auth.GET("/applications/:id/audit-trails", handlers.GetAuditTrails)

	auth.POST("/applications/assign", handlers.AssignApplications, middleware.RoleMiddleware(models.RoleSupervisor))
	auth.POST("/applications/transfer", handlers.TransferApplication, middleware.RoleMiddleware(models.RoleSupervisor))

	auth.POST("/applications/visit", handlers.MarkVisited, middleware.RoleMiddleware(models.RoleCommissioner))

	auth.POST("/applications/submit-review", handlers.SubmitForReview, middleware.RoleMiddleware(models.RoleCommissioner))
	auth.POST("/applications/batch-submit-review", handlers.BatchSubmitForReview, middleware.RoleMiddleware(models.RoleCommissioner))
	auth.POST("/applications/review", handlers.ReviewApplication, middleware.RoleMiddleware(models.RoleSupervisor))

	auth.POST("/applications/confirm", handlers.ConfirmRegistration, middleware.RoleMiddleware(models.RoleDirector))

	auth.POST("/applications/reject", handlers.RejectApplication, middleware.RoleMiddleware(models.RoleSupervisor, models.RoleDirector))
	auth.POST("/applications/reapply", handlers.ReapplyApplication, middleware.RoleMiddleware(models.RoleCommissioner))

	port := "8008"
	log.Printf("Server starting on port %s...", port)
	log.Printf("API endpoints:")
	log.Printf("  POST   /api/login")
	log.Printf("  GET    /api/me")
	log.Printf("  GET    /api/users")
	log.Printf("  GET    /api/statistics")
	log.Printf("  GET    /api/applications")
	log.Printf("  POST   /api/applications")
	log.Printf("  GET    /api/applications/:id")
	log.Printf("  GET    /api/applications/node/:node")

	if err := e.Start(":" + port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
