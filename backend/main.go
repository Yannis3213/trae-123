package main

import (
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"training-enrollment-backend/internal/database"
	"training-enrollment-backend/internal/handler"
	"training-enrollment-backend/seed"
)

func main() {
	dbPath := "./data/enrollment.db"
	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database:", err)
	}
	defer database.CloseDB()

	if err := seed.SeedData(database.DB); err != nil {
		log.Fatalf("Failed to seed data:", err)
	}

	r := chi.NewRouter()

	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3009"},
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders: []string{"Link"},
		AllowCredentials: false,
		MaxAge:           300,
	}))

	authHandler := handler.NewAuthHandler()
	formHandler := handler.NewEnrollmentFormHandler()

	r.Route("/api", func(r chi.Router) {
		r.Post("/auth/login", authHandler.Login)

		r.Route("/enrollment-forms", func(r chi.Router) {
			r.Get("/", formHandler.GetList)
			r.Get("/statistics", formHandler.GetStatistics)
			r.Post("/batch-archive", formHandler.BatchArchive)

			r.Route("/{id}", func(r chi.Router) {
				r.Get("/", formHandler.GetByID)
				r.Put("/", formHandler.Update)
				r.Post("/submit", formHandler.Submit)
				r.Post("/approve", formHandler.Approve)
				r.Post("/reject", formHandler.Reject)
				r.Post("/archive", formHandler.Archive)
				r.Get("/audit-logs", formHandler.GetAuditLogs)
			})
		})
	})

	port := "8009"
	log.Printf("Server starting on port %s...", port)
	log.Printf("Database: %s", dbPath)
	log.Fatal(http.ListenAndServe(":"+port, r))
}
