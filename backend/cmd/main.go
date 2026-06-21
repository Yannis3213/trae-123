package main

import (
	"log"

	"github.com/gofiber/fiber/v2"
	"k12-service-order/internal/database"
	"k12-service-order/internal/handlers"
	"k12-service-order/internal/middleware"
	"k12-service-order/internal/seed"
)

func main() {
	database.InitDB()
	seed.SeedData(database.DB)
	seed.PrintSeedInfo()

	app := fiber.New(fiber.Config{
		AppName: "K12培训机构-历史记录追溯课程服务单系统",
	})

	app.Use(middleware.CORSMiddleware())

	api := app.Group("/api")

	api.Post("/login", handlers.Login)
	api.Post("/logout", handlers.Logout)

	auth := api.Group("")
	auth.Use(middleware.AuthMiddleware())

	auth.Get("/me", handlers.GetCurrentUser)
	auth.Get("/users", handlers.GetAllUsers)

	auth.Get("/students", handlers.GetStudents)
	auth.Get("/students/:id", handlers.GetStudentByID)

	auth.Get("/course-schedules", handlers.GetCourseSchedules)
	auth.Get("/after-class-feedbacks", handlers.GetAfterClassFeedbacks)

	auth.Get("/service-orders", handlers.GetServiceOrders)
	auth.Get("/service-orders/:id", handlers.GetServiceOrderByID)
	auth.Post("/service-orders", handlers.CreateServiceOrder)
	auth.Get("/service-orders/:id/histories", handlers.GetOrderHistories)
	auth.Get("/service-orders/check/duplicate", handlers.CheckDuplicate)

	auth.Post("/service-orders/:id/submit-verification", handlers.SubmitForVerification)
	auth.Post("/service-orders/:id/verify", handlers.VerifyOrder)
	auth.Post("/service-orders/:id/return", handlers.ReturnOrder)
	auth.Post("/service-orders/:id/correct", handlers.CorrectOrder)
	auth.Post("/service-orders/:id/principal-review", handlers.PrincipalReview)

	auth.Post("/service-orders/batch", handlers.BatchOperation)

	log.Println("服务器启动在 :8004 端口")
	log.Fatal(app.Listen(":8004"))
}
