package main

import (
	"log"

	"property-service/db"
	"property-service/handlers"
	"property-service/middleware"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
)

func main() {
	db.InitDB()

	app := fiber.New(fiber.Config{
		AppName: "物业服务中心-历史记录追溯报修工单系统",
	})

	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins:     "http://localhost:3001",
		AllowMethods:     "GET,POST,PUT,DELETE,OPTIONS",
		AllowHeaders:     "Origin,Content-Type,Accept,X-User-ID,X-User-Role,X-User-Name",
		ExposeHeaders:    "Content-Length",
		AllowCredentials: true,
	}))

	api := app.Group("/api")

	api.Post("/login", handlers.Login)
	api.Get("/users", handlers.ListUsers)

	auth := api.Group("", middleware.AuthRequired())

	auth.Get("/stats", handlers.GetStats)
	auth.Get("/workorders", handlers.ListWorkOrders)
	auth.Post("/workorders", middleware.RequirePermission("create"), handlers.CreateWorkOrder)
	auth.Put("/workorders", handlers.EditWorkOrder)
	auth.Get("/workorders/:id", middleware.RequirePermission("view_detail"), handlers.GetWorkOrder)
	auth.Get("/workorders/:id/records", middleware.RequirePermission("view_detail"), handlers.GetProcessingRecords)
	auth.Get("/workorders/:id/audit", middleware.RequirePermission("view_detail"), handlers.GetAuditLogs)
	auth.Post("/workorders/transition", handlers.TransitionWorkOrder)
	auth.Post("/workorders/batch", handlers.BatchProcess)

	log.Println("物业服务中心-历史记录追溯报修工单系统 后端启动于 :8001")
	log.Fatal(app.Listen(":8001"))
}
