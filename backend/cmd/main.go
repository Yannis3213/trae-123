package main

import (
	"log"
	"net/http"
	"os"

	"batch-order-system/internal/db"
	"batch-order-system/internal/handler"
	"batch-order-system/internal/middleware"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	if err := os.MkdirAll("./data", 0755); err != nil {
		log.Fatal("create data dir:", err)
	}

	database, err := db.InitDB("./data/batch_orders.db")
	if err != nil {
		log.Fatal("init db:", err)
	}
	defer database.Close()

	if err := db.SeedDemoData(database); err != nil {
		log.Fatal("seed data:", err)
	}

	h := &handler.Handler{DB: database}

	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3008"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		ExposedHeaders:   []string{"Content-Disposition"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Post("/api/auth/login", h.Login)

	r.Group(func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/api/auth/me", h.Me)

		r.Route("/api/batch-orders", func(r chi.Router) {
			r.Get("/", h.ListBatchOrders)
			r.Post("/", middleware.RequireRole("production_planner")(http.HandlerFunc(h.CreateBatchOrder)).ServeHTTP)
			r.Post("/batch-action", h.BatchAction)
			r.Get("/{id}", h.GetBatchOrder)
			r.Put("/{id}", h.UpdateBatchOrder)
			r.Post("/{id}/supplement", middleware.RequireRole("production_planner")(http.HandlerFunc(h.SupplementBatchOrder)).ServeHTTP)
			r.Post("/{id}/submit", h.SubmitForReview)
			r.Post("/{id}/review", middleware.RequireRole("qc_supervisor")(http.HandlerFunc(h.ReviewBatchOrder)).ServeHTTP)
			r.Post("/{id}/archive", middleware.RequireRole("production_manager")(http.HandlerFunc(h.ArchiveBatchOrder)).ServeHTTP)
			r.Post("/{id}/correct", h.CorrectBatchOrder)
		})

		r.Get("/api/processing-records", h.ListProcessingRecords)
		r.Post("/api/processing-records", h.CreateProcessingRecord)

		r.Get("/api/sample-archives", h.ListSampleArchives)
		r.Post("/api/sample-archives", h.CreateSampleArchive)

		r.Get("/api/audit-trail", h.ListAuditTrail)
		r.Post("/api/audit-trail", h.CreateAuditTrailEntry)

		r.Get("/api/notifications", h.ListNotifications)
		r.Put("/api/notifications/{id}/read", h.MarkNotificationRead)

		r.Get("/api/statistics/overview", h.GetOverview)
		r.Get("/api/statistics/by-status", h.GetByStatus)
		r.Get("/api/statistics/by-month", h.GetByMonth)

		r.Get("/api/export/csv", h.ExportCSV)
	})

	log.Println("Server starting on :8008")
	if err := http.ListenAndServe(":8008", r); err != nil {
		log.Fatal("server error:", err)
	}
}
