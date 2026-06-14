package main

import (
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	chimiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"first-inspection-system/config"
	"first-inspection-system/database"
	"first-inspection-system/handlers"
	"first-inspection-system/middleware"
	"first-inspection-system/seed"
)

func main() {
	if err := database.InitDB(); err != nil {
		log.Fatalf("Failed to init database: %v", err)
	}
	if err := seed.SeedDB(database.DB); err != nil {
		log.Fatalf("Failed to seed database: %v", err)
	}

	r := chi.NewRouter()
	r.Use(chimiddleware.Logger)
	r.Use(chimiddleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{config.FrontendOrigin},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"status":"ok","port":"8009"}`))
	})
	r.Post("/api/login", handlers.Login)

	r.Route("/api", func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)
		r.Get("/me", handlers.CurrentUser)
		r.Get("/users", handlers.ListUsers)
		r.Get("/statistics", handlers.GetStatistics)

		r.Route("/inspections", func(r chi.Router) {
			r.Post("/", handlers.CreateInspection)
			r.Get("/", handlers.ListInspections)
			r.Get("/{id}", handlers.GetInspection)
			r.Post("/process", handlers.ProcessInspection)
			r.Post("/batch", handlers.BatchProcess)
			r.Post("/attachments", handlers.UploadAttachment)
		})
	})

	log.Printf("Backend server starting on port %s", config.ServerPort)
	if err := http.ListenAndServe(config.ServerPort, r); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
