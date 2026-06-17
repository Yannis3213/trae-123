package main

import (
	"log"
	"sports-registration/database"
	"sports-registration/handlers"
	"sports-registration/middleware"
	"sports-registration/models"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
)

func main() {
	err := database.Init("./sports.db")
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	app := fiber.New(fiber.Config{
		AppName: "体育场馆-月底集中处理赛事报名单系统",
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins:     "http://localhost:3006",
		AllowMethods:     "GET,POST,PUT,DELETE,OPTIONS",
		AllowHeaders:     "Origin,Content-Type,Accept,Authorization",
		AllowCredentials: true,
	}))

	app.Use(logger.New())

	api := app.Group("/api")

	api.Post("/login", handlers.Login)

	auth := api.Group("")
	auth.Use(middleware.AuthRequired())

	auth.Get("/me", handlers.GetCurrentUser)
	auth.Get("/users", middleware.RoleRequired(models.RoleVenueReviewer), handlers.GetUsers)
	auth.Post("/users", middleware.RoleRequired(models.RoleVenueReviewer), handlers.CreateUser)
	auth.Get("/users/:id", handlers.GetUserByID)

	auth.Get("/registrations", handlers.GetRegistrations)
	auth.Get("/registrations/line/:line", handlers.GetRegistrationsByLine)
	auth.Get("/registrations/:id", handlers.GetRegistration)
	auth.Post("/registrations", middleware.RoleRequired(models.RoleRegistrationClerk), handlers.CreateRegistration)
	auth.Put("/registrations/:id", handlers.UpdateRegistration)
	auth.Delete("/registrations/:id", handlers.DeleteRegistration)
	auth.Post("/registrations/batch-update", handlers.BatchUpdateStatus)

	auth.Get("/statistics", handlers.GetStatistics)

	auth.Get("/audit-logs", handlers.GetAuditLogs)

	auth.Get("/evidence-files", handlers.GetEvidenceFiles)
	auth.Get("/evidence-files/registration/:id", handlers.GetEvidenceFiles)
	auth.Get("/batch-operations", handlers.GetBatchOperations)
	auth.Get("/batch-results", handlers.GetBatchResults)
	auth.Get("/batch-results/operation/:id", handlers.GetBatchResults)

	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "体育场馆-月底集中处理赛事报名单系统运行正常",
		})
	})

	log.Println("Server starting on :8006")
	log.Println("体育场馆-月底集中处理赛事报名单系统已启动")
	log.Fatal(app.Listen(":8006"))
}
