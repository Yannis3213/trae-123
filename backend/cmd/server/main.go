package main

import (
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"trae-123-8/backend/internal/database"
	customMiddleware "trae-123-8/backend/internal/middleware"
	"trae-123-8/backend/internal/handlers"
	"trae-123-8/backend/internal/models"
	"trae-123-8/backend/internal/seeds"
)

func main() {
	database.Init()
	defer database.Close()

	database.CreateTables()
	seeds.Seed(database.DB)

	r := chi.NewRouter()

	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(customMiddleware.CorsMiddleware())

	r.Route("/api", func(r chi.Router) {
		r.Post("/login", handlers.Login)

		r.Group(func(r chi.Router) {
			r.Use(customMiddleware.AuthMiddleware)

			r.Get("/me", handlers.GetCurrentUser)
			r.Get("/statistics", handlers.GetStatistics)
			r.Get("/monthly-queue", handlers.GetMonthlyQueue)

			r.Route("/applications", func(r chi.Router) {
				r.Get("/", handlers.GetApplications)
				r.Post("/", customMiddleware.RequireRole(models.RoleRegistrar)(http.HandlerFunc(handlers.CreateApplication)).ServeHTTP)

				r.Route("/{id}", func(r chi.Router) {
					r.Get("/", handlers.GetApplication)
					r.Get("/logs", handlers.GetApplicationLogs)
					r.Patch("/status", handlers.UpdateApplicationStatus)
				})
			})
		})
	})

	log.Println("Server starting on :8008")
	log.Fatal(http.ListenAndServe(":8008", r))
}
