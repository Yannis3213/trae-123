package main

import (
	"log"
	"net/http"
	"os"

	"central-kitchen-delivery/internal/database"
	"central-kitchen-delivery/internal/handlers"
	"central-kitchen-delivery/internal/middleware"
	"central-kitchen-delivery/internal/models"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: .env file not found, using defaults")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8005"
	}
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./delivery.db"
	}
	corsOrigin := os.Getenv("CORS_ORIGIN")
	if corsOrigin == "" {
		corsOrigin = "http://localhost:3005"
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.Close()

	if err := database.SeedData(); err != nil {
		log.Fatalf("Failed to seed database: %v", err)
	}

	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(chimw.RequestID)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{corsOrigin},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok"}`))
	})

	r.Post("/api/auth/login", handlers.Login)

	r.Route("/api", func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/auth/me", handlers.GetCurrentUser)
		r.Get("/users", handlers.GetUsers)

		r.Route("/delivery-orders", func(r chi.Router) {
			r.Get("/", handlers.GetDeliveryOrders)

			r.Route("/{id}", func(r chi.Router) {
				r.Get("/", handlers.GetDeliveryOrder)
				r.Put("/", handlers.UpdateDeliveryOrder)
				r.Post("/transition", handlers.TransitionStatus)
				r.Get("/validate", handlers.ValidateBeforeArchive)
				r.Post("/attachments", handlers.UploadAttachment)
				r.Delete("/attachments/{attachmentId}", handlers.DeleteAttachment)
				r.Get("/audit-trails", handlers.GetAuditTrails)
				r.Post("/audit-remarks", handlers.AddAuditRemark)
			})
		})

		r.Post("/batch-process", handlers.BatchProcess)
		r.Post("/batch-import", handlers.BatchImport)

		r.Route("/import-records", func(r chi.Router) {
			r.Get("/", handlers.GetImportRecords)
			r.Get("/{id}", handlers.GetImportRecordDetails)
			r.Post("/{id}/retry", handlers.RetryImport)
		})
	})

	_ = models.StatusPending

	log.Printf("Server starting on port %s...", port)
	log.Printf("CORS origin: %s", corsOrigin)
	log.Printf("Database: %s", dbPath)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
