package main

import (
	"fmt"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"water-workorder/internal/config"
	"water-workorder/internal/database"
	"water-workorder/internal/handlers"
	appmiddleware "water-workorder/internal/middleware"
)

func main() {
	config.Load()
	database.Init()

	r := chi.NewRouter()

	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(appmiddleware.CORS())

	authHandler := handlers.NewAuthHandler()
	woHandler := handlers.NewWorkOrderHandler()
	importHandler := handlers.NewImportHandler()

	r.Post("/api/auth/login", authHandler.Login)

	r.Route("/api", func(r chi.Router) {
		r.Use(appmiddleware.Auth)

		r.Get("/auth/me", authHandler.GetCurrentUser)

		r.Get("/workorders/stats", woHandler.GetStats)
		r.Get("/workorders", woHandler.GetList)
		r.Post("/workorders", woHandler.Create)
		r.Get("/workorders/{id}", woHandler.GetDetail)
		r.Put("/workorders/{id}/report", woHandler.UpdateReport)
		r.Put("/workorders/{id}/dispatch", woHandler.UpdateDispatch)
		r.Put("/workorders/{id}/visit", woHandler.UpdateVisit)
		r.Post("/workorders/status", woHandler.UpdateStatus)
		r.Post("/workorders/batch-status", woHandler.BatchUpdateStatus)

		r.Post("/import", importHandler.Import)
		r.Post("/import/retry", importHandler.RetryItems)
		r.Get("/import/batches", importHandler.GetBatches)
		r.Get("/import/batches/{id}", importHandler.GetBatchDetail)
		r.Get("/import/ledgers", importHandler.GetLedgers)
	})

	addr := fmt.Sprintf("%s:%d", config.AppConfig.ServerHost, config.AppConfig.ServerPort)
	log.Printf("Server starting on %s", addr)
	log.Printf("Frontend URL: %s", config.AppConfig.FrontendURL)
	log.Printf("Database: %s", config.AppConfig.DBPath)

	if err := http.ListenAndServe(addr, r); err != nil {
		log.Fatalf("Server failed to start: %v", err)
	}
}
