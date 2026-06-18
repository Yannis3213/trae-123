package routes

import (
	"garment-factory-outsourcing/handlers"
	"garment-factory-outsourcing/middleware"
	"garment-factory-outsourcing/models"

	"github.com/go-chi/chi/v5"
)

func SetupRoutes(r *chi.Mux, h handlers.Handler, m middleware.Middleware) {
	middleware.BaseMiddleware(r)

	r.Get("/", h.Home)

	r.Route("/api", func(r chi.Router) {
		r.Route("/auth", func(r chi.Router) {
			r.Post("/login", h.Login)

			r.Group(func(r chi.Router) {
				r.Use(m.AuthMiddleware)
				r.Get("/me", h.GetCurrentUser)
			})
		})

		r.Group(func(r chi.Router) {
			r.Use(m.AuthMiddleware)

			r.Get("/orders", h.ListOrders)
			r.Get("/orders/{id}", h.GetOrder)
			r.Get("/orders/{id}/audit-logs", h.GetOrderAuditLogs)
			r.Get("/statistics", h.GetStatistics)
			r.Get("/audit-logs", h.GetAllAuditLogs)
			r.Post("/exceptions/{id}/resolve", h.ResolveException)

			r.Group(func(r chi.Router) {
				r.Use(m.RoleMiddleware(models.RoleRegistrar))

				r.Post("/orders", h.CreateOrder)
				r.Put("/orders/{id}", h.UpdateOrder)
				r.Delete("/orders/{id}", h.DeleteOrder)
				r.Post("/orders/{id}/submit", h.SubmitForCheck)
				r.Post("/orders/{id}/corrections/{cid}/handle", h.HandleCorrection)
				r.Post("/orders/{id}/evidence", h.UploadEvidence)
			})

			r.Group(func(r chi.Router) {
				r.Use(m.RoleMiddleware(models.RoleSupervisor))

				r.Post("/orders/{id}/start-check", h.StartCheck)
				r.Post("/orders/{id}/pass-check", h.PassCheck)
				r.Post("/orders/{id}/return", h.ReturnForCorrection)
				r.Post("/orders/{id}/mark-shortage", h.MarkShortage)
				r.Post("/orders/{id}/submit-review", h.SubmitForReview)
			})

			r.Group(func(r chi.Router) {
				r.Use(m.RoleMiddleware(models.RoleSupervisor, models.RoleReviewer))

				r.Post("/orders/{id}/mark-overdue", h.MarkOverdue)
				r.Post("/orders/batch", h.BatchHandle)
			})

			r.Group(func(r chi.Router) {
				r.Use(m.RoleMiddleware(models.RoleReviewer))

				r.Post("/orders/{id}/pass-review", h.PassReview)
				r.Post("/orders/{id}/mark-conflict", h.MarkConflict)
			})
		})
	})
}
