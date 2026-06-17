package main

import (
	"backend/database"
	"backend/handlers"
	"backend/middleware"
	"fmt"
	"log"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
)

func main() {
	if err := database.InitDB(); err != nil {
		log.Fatal("数据库初始化失败:", err)
	}
	fmt.Println("数据库初始化成功")

	app := fiber.New(fiber.Config{
		AppName: "ColdChain API",
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins: "http://localhost:3008",
		AllowMethods: "GET,POST,PUT,DELETE,OPTIONS",
		AllowHeaders: "Content-Type,Authorization",
	}))

	app.Use(middleware.AuthRequired())

	api := app.Group("/api")

	api.Post("/login", handlers.Login)
	api.Get("/me", handlers.GetMe)
	api.Post("/seed", handlers.SeedData)

	api.Get("/orders", handlers.ListOrders)
	api.Get("/orders/export", handlers.ExportOrders)
	api.Get("/orders/:id", handlers.GetOrder)
	api.Post("/orders", handlers.CreateOrder)
	api.Put("/orders/:id", handlers.UpdateOrder)
	api.Put("/orders/:id/status", handlers.ChangeStatus)

	api.Post("/batch/import", handlers.BatchImport)
	api.Get("/batch", handlers.ListBatches)
	api.Get("/batch/:batchId", handlers.GetBatch)
	api.Get("/batch/:batchId/retries", handlers.ListRetryRecordsByBatch)
	api.Get("/batch/:batchId/trace", handlers.GetTraceTimelineByBatch)
	api.Post("/batch/retry/:detailId", handlers.RetryImport)

	api.Get("/orders/:orderNo/retries", handlers.ListRetryRecordsByOrder)
	api.Get("/orders/:orderNo/trace", handlers.GetTraceTimelineByOrder)

	api.Get("/audit", handlers.ListAuditLogs)

	log.Fatal(app.Listen(":8008"))
}
