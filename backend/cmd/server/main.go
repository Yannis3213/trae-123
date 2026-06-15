package main

import (
	"fmt"
	"log"
	"os"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/joho/godotenv"
	"instrument-maintenance/internal/database"
	"instrument-maintenance/internal/handlers"
	"instrument-maintenance/internal/middleware"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: No .env file found, using defaults")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8006"
	}
	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:3006"
	}
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/maintenance.db"
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := database.SeedData(); err != nil {
		log.Fatalf("Failed to seed data: %v", err)
	}

	app := fiber.New(fiber.Config{
		AppName:      "Instrument Maintenance System",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
	})

	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins: frontendURL,
		AllowMethods: "GET,POST,PUT,DELETE,PATCH,OPTIONS",
		AllowHeaders: "Origin,Content-Type,Accept,Authorization,X-User-ID,X-User-Role",
		AllowCredentials: true,
	}))

	app.Use(middleware.AuthMiddleware())

	api := app.Group("/api")

	auth := api.Group("/auth")
	auth.Post("/login", handlers.Login)
	auth.Get("/current-user", handlers.GetCurrentUser)

	orders := api.Group("/maintenance-orders")
	orders.Get("", handlers.ListMaintenanceOrders)
	orders.Get("/:id", handlers.GetMaintenanceOrder)
	orders.Post("", handlers.CreateMaintenanceOrder)
	orders.Put("/:id", handlers.UpdateMaintenanceOrder)
	orders.Delete("/:id", handlers.DeleteMaintenanceOrder)
	orders.Post("/batch-import", handlers.BatchImportOrders)
	orders.Post("/batch-process", handlers.BatchProcessOrders)
	orders.Post("/:id/submit", handlers.SubmitOrder)
	orders.Post("/:id/return", handlers.ReturnOrder)
	orders.Get("/:id/audit-logs", handlers.GetAuditLogs)
	orders.Get("/:id/processing-records", handlers.GetProcessingRecords)
	orders.Get("/:id/attachments", handlers.ListAttachments)
	orders.Post("/:id/attachments", handlers.CreateAttachment)
	orders.Delete("/:id/attachments/:attachment_id", handlers.DeleteAttachment)

	api.Get("/stats", handlers.GetStats)
	api.Get("/instruments", handlers.ListInstruments)
	api.Get("/users", handlers.ListUsers)
	api.Get("/batch-imports", handlers.ListBatchImports)
	api.Get("/batch-imports/:id", handlers.GetBatchImportDetail)

	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Instrument Maintenance API is running",
		})
	})

	log.Printf("Server starting on port %s", port)
	log.Printf("Frontend URL allowed: %s", frontendURL)
	if err := app.Listen(fmt.Sprintf(":%s", port)); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
