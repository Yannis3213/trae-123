package main

import (
	"log"

	"backend/database"
	"backend/handlers"
	"backend/middleware"

	"github.com/gofiber/fiber/v2"
)

func main() {
	database.InitDB()

	app := fiber.New(fiber.Config{
		AppName: "WitnessSamplingSystem",
	})

	app.Use(middleware.CORSConfig())

	api := app.Group("/api")

	api.Post("/auth/login", handlers.Login)
	api.Get("/auth/me", handlers.GetMe)

	forms := api.Group("/forms", middleware.AuthRequired())
	forms.Get("/", handlers.GetForms)
	forms.Get("/stats", handlers.GetFormStats)
	forms.Get("/:id", handlers.GetForm)
	forms.Post("/", handlers.CreateForm)
	forms.Put("/:id", handlers.UpdateForm)
	forms.Delete("/:id", handlers.DeleteForm)
	forms.Post("/:id/submit", handlers.SubmitForm)
	forms.Post("/:id/process", handlers.ProcessForm)
	forms.Post("/:id/review", handlers.ReviewForm)
	forms.Post("/:id/return", handlers.ReturnForm)

	api.Post("/batch/process", middleware.AuthRequired(), handlers.BatchProcess)

	api.Get("/audit/:formId", middleware.AuthRequired(), handlers.GetAuditLogs)

	api.Get("/export", middleware.AuthRequired(), handlers.ExportCSV)

	log.Fatal(app.Listen(":8007"))
}
