package main

import (
	"follow-up-system/internal/database"
	"follow-up-system/internal/handlers"
	"log"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
)

func main() {
	if err := database.InitDB(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := database.SeedDemoData(); err != nil {
		log.Fatalf("Failed to seed demo data: %v", err)
	}

	app := fiber.New(fiber.Config{
		AppName: "社区卫生服务中心-历史记录追溯随访记录系统",
	})

	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins:     "http://localhost:3003, http://127.0.0.1:3003",
		AllowMethods:     "GET,POST,PUT,DELETE,OPTIONS",
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization",
		AllowCredentials: true,
	}))

	api := app.Group("/api")

	auth := api.Group("/auth")
	auth.Post("/login", handlers.Login)
	auth.Get("/users", handlers.GetUsers)

	followUp := api.Group("/followup")
	followUp.Get("/", handlers.GetFollowUpRecords)
	followUp.Get("/pending", handlers.GetPendingList)
	followUp.Get("/statistics", handlers.GetStatistics)
	followUp.Get("/summary", handlers.GetDashboardSummary)
	followUp.Get("/:id", handlers.GetFollowUpDetail)
	followUp.Post("/", handlers.CreateFollowUpRecord)
	followUp.Put("/:id/status", handlers.UpdateFollowUpStatus)
	followUp.Post("/batch", handlers.BatchUpdateFollowUpStatus)

	appeal := api.Group("/appeal")
	appeal.Get("/", handlers.GetAppeals)
	appeal.Get("/:id", handlers.GetAppealDetail)
	appeal.Post("/", handlers.CreateAppeal)
	appeal.Put("/:id", handlers.ProcessAppeal)

	evidence := api.Group("/evidence")
	evidence.Get("/", handlers.GetEvidences)
	evidence.Post("/", handlers.UploadEvidence)

	app.Get("/api/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "社区卫生服务中心-历史记录追溯随访记录系统运行正常",
		})
	})

	log.Println("Server starting on port 8003...")
	log.Println("社区卫生服务中心-历史记录追溯随访记录系统已启动")
	if err := app.Listen(":8003"); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
