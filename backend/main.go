package main

import (
	"backend/config"
	"backend/handlers"
	"backend/middleware"
	"backend/models"
	"backend/seed"
	"database/sql"
	"fmt"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	_ "modernc.org/sqlite"
)

func main() {
	if err := config.Load(); err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	db, err := sql.Open("sqlite", config.AppConfig.DBPath)
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}
	defer db.Close()

	if err := models.InitDB(db); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := seed.SeedDatabase(db); err != nil {
		log.Fatalf("Failed to seed database: %v", err)
	}

	models.SetDB(db)

	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{config.AppConfig.CORSOrigin},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Post("/api/auth/login", handlers.Login)

	r.Group(func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/api/auth/me", handlers.GetCurrentUser)

		r.Route("/api/billing-changes", func(r chi.Router) {
			r.Get("/", handlers.ListBillingChanges)
			r.Post("/", handlers.CreateBillingChange)
			r.Get("/{id}", handlers.GetBillingChange)
			r.Put("/{id}/verify", handlers.VerifyBillingChange)
			r.Put("/{id}/review", handlers.ReviewBillingChange)
			r.Put("/{id}/return", handlers.ReturnBillingChange)
			r.Post("/batch-verify", handlers.BatchVerifyBillingChanges)
			r.Post("/batch-review", handlers.BatchReviewBillingChanges)
			r.Get("/{id}/audit-trails", handlers.GetAuditTrails)
			r.Get("/statistics", handlers.GetStatistics)
			r.Get("/expiration-stats", handlers.GetExpirationStats)
			r.Post("/batch-expiration", handlers.BatchProcessExpiration)
		})

		r.Get("/api/roles", handlers.ListRoles)
		r.Get("/api/users", handlers.ListUsers)
	})

	addr := fmt.Sprintf(":%d", config.AppConfig.Port)
	log.Printf("Server starting on port %d...", config.AppConfig.Port)
	log.Fatal(http.ListenAndServe(addr, r))
}
