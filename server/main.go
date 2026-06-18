package main

import (
	"log"
	"net/http"

	"guide-dispatch-server/db"
	"guide-dispatch-server/handler"
	"guide-dispatch-server/middleware"
	"guide-dispatch-server/repository"
	"guide-dispatch-server/service"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
)

func main() {
	if err := db.InitDB("data/guide_dispatch.db"); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	db.SeedData()

	repo := repository.NewRepository()
	svc := service.NewService(repo)

	authHandler := handler.NewAuthHandler(svc)
	dispatchHandler := handler.NewDispatchHandler(svc)
	statsHandler := handler.NewStatsHandler(svc)
	attachmentHandler := handler.NewAttachmentHandler(svc, "data/uploads")

	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(middleware.CORS("http://localhost:3004"))

	r.Post("/api/v1/auth/login", authHandler.Login)

	r.Group(func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/api/v1/users/me", authHandler.GetCurrentUser)

		r.Get("/api/v1/dispatches/stats", statsHandler.GetStats)

		r.Get("/api/v1/dispatches", dispatchHandler.ListDispatches)
		r.Post("/api/v1/dispatches", dispatchHandler.CreateDispatch)
		r.Post("/api/v1/dispatches/batch-submit", dispatchHandler.BatchSubmit)
		r.Post("/api/v1/dispatches/batch-return", dispatchHandler.BatchReturn)

		r.Route("/api/v1/dispatches/{id}", func(r chi.Router) {
			r.Get("/", dispatchHandler.GetDispatch)
			r.Put("/", dispatchHandler.UpdateDispatch)
			r.Post("/submit", dispatchHandler.SubmitDispatch)
			r.Post("/review", dispatchHandler.ReviewDispatch)
			r.Post("/confirm", dispatchHandler.ConfirmDispatch)
			r.Post("/return", dispatchHandler.ReturnDispatch)
			r.Post("/attachments", attachmentHandler.UploadAttachment)
			r.Get("/trails", dispatchHandler.GetTrails)
		})
	})

	log.Println("Server starting on :8004")
	if err := http.ListenAndServe(":8004", r); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
