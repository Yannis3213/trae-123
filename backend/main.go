package main

import (
	"log"
	"net/http"

	"gas-repair-backend/db"
	"gas-repair-backend/handlers"
	"gas-repair-backend/middleware"

	"github.com/go-chi/chi/v5"
)

func main() {
	database, err := db.InitDB("./gas_repair.db")
	if err != nil {
		log.Fatal("Failed to initialize database:", err)
	}
	defer database.Close()

	if err := db.SeedData(database); err != nil {
		log.Fatal("Failed to seed data:", err)
	}

	authHandler := &handlers.AuthHandler{DB: database}
	orderHandler := &handlers.RepairOrderHandler{DB: database}
	statsHandler := &handlers.StatsHandler{DB: database}
	notifHandler := &handlers.NotificationHandler{DB: database}

	r := chi.NewRouter()

	r.Use(middleware.CORS)

	r.Route("/api", func(r chi.Router) {
		r.Post("/login", authHandler.Login)

		r.Group(func(r chi.Router) {
			r.Use(middleware.Auth(database))

			r.Get("/me", authHandler.Me)
			r.Get("/stats", statsHandler.Stats)
			r.Get("/export", orderHandler.ExportCSV)
			r.Get("/notifications", notifHandler.List)
			r.Put("/notifications/{id}/read", notifHandler.MarkRead)

			r.Post("/orders", orderHandler.Create)
			r.Get("/orders", orderHandler.List)
			r.Get("/orders/{id}", orderHandler.Get)
			r.Put("/orders/{id}", orderHandler.Update)
			r.Post("/orders/{id}/review", orderHandler.Review)
			r.Post("/orders/{id}/confirm", orderHandler.Confirm)
			r.Post("/orders/{id}/correct", orderHandler.Correct)
			r.Post("/orders/{id}/dispatch", orderHandler.Dispatch)
			r.Post("/orders/{id}/callback", orderHandler.Callback)
		})
	})

	log.Println("Server starting on :8006")
	if err := http.ListenAndServe(":8006", r); err != nil {
		log.Fatal("Server failed:", err)
	}
}
