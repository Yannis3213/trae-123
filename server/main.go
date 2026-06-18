package main

import (
	"agri-service-server/database"
	"agri-service-server/handlers"
	"log"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
)

func main() {
	if err := database.InitDB("./data/agri.db"); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	app := fiber.New(fiber.Config{
		AppName: "农业合作社-批量导入后校验农机服务单系统",
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins:     "http://localhost:3001",
		AllowMethods:     "GET,POST,PUT,DELETE,OPTIONS",
		AllowHeaders:     "Origin,Content-Type,Accept,Authorization",
		AllowCredentials: true,
	}))

	app.Get("/api/stats", handlers.GetStats)
	app.Get("/api/orders", handlers.ListOrders)
	app.Get("/api/orders/:id", handlers.GetOrder)
	app.Post("/api/orders", handlers.CreateOrder)
	app.Put("/api/orders/:id", handlers.UpdateOrder)
	app.Post("/api/orders/:id/confirm-work", handlers.ConfirmWork)
	app.Post("/api/orders/:id/verify", handlers.VerifyOrder)
	app.Post("/api/orders/:id/settle-fee", handlers.SettleFee)
	app.Post("/api/orders/transition", handlers.TransitionStatus)
	app.Post("/api/orders/batch-import", handlers.BatchImport)
	app.Post("/api/orders/batch-import/:batchNo/retry", handlers.RetryImport)
	app.Get("/api/import-records", handlers.GetImportRecords)
	app.Get("/api/operation-logs", handlers.GetOperationLogs)

	log.Println("Server starting on :8001")
	if err := app.Listen(":8001"); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
