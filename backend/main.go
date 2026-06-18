package main

import (
	"log"

	"driver-review-system/database"
	"driver-review-system/handlers"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
)

func main() {
	database.Connect()

	app := fiber.New(fiber.Config{
		AppName: "货运物流公司-月底集中处理司机审核单系统",
	})

	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins: "http://localhost:3001,http://127.0.0.1:3001",
		AllowHeaders: "Origin,Content-Type,Accept,Authorization",
		AllowMethods: "GET,POST,PUT,DELETE,OPTIONS,PATCH",
	}))

	api := app.Group("/api")

	api.Post("/login", handlers.Login)

	api.Get("/reviews", handlers.GetReviews)
	api.Get("/reviews/:id", handlers.GetReview)
	api.Post("/reviews", handlers.CreateReview)
	api.Put("/reviews/:id/status", handlers.UpdateReviewStatus)
	api.Post("/reviews/:id/corrections", handlers.AddCorrection)
	api.Post("/corrections/:correctionId/resolve", handlers.ResolveCorrection)
	api.Post("/reviews/:id/resubmit", handlers.ResubmitReview)
	api.Post("/reviews/:id/evidence", handlers.AddEvidence)
	api.Get("/stats", handlers.GetStats)

	log.Println("Server starting on :8001")
	log.Fatal(app.Listen(":8001"))
}
