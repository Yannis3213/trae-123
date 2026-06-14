package routes

import (
	"settlement-system/handlers"
	"settlement-system/middleware"
	"settlement-system/models"

	"github.com/gofiber/fiber/v2"
)

func SetupRoutes(app *fiber.App) {
	api := app.Group("/api")

	api.Get("/roles", handlers.GetRoleList)
	api.Post("/seed", handlers.InitSeedData)

	auth := api.Group("")
	auth.Use(middleware.AuthMiddleware())

	auth.Get("/user/current", handlers.GetCurrentUser)

	registration := auth.Group("/registration")
	registration.Use(middleware.RoleMiddleware(models.RoleRegistrar))

	registration.Get("/orders", handlers.GetSettlementList)
	registration.Get("/orders/:id", handlers.GetSettlementDetail)
	registration.Post("/orders", handlers.CreateSettlementOrder)
	registration.Post("/orders/:id/submit", handlers.SubmitForAudit)
	registration.Put("/orders/:id/correct", handlers.CorrectOrder)
	registration.Get("/leaders", handlers.GetGroupLeaders)

	verification := auth.Group("/verification")
	verification.Use(middleware.RoleMiddleware(models.RoleAuditor))

	verification.Get("/orders", handlers.GetSettlementList)
	verification.Get("/orders/:id", handlers.GetSettlementDetail)
	verification.Post("/orders/:id/approve", handlers.ApproveOrder)
	verification.Post("/orders/:id/return", handlers.ReturnOrder)
	verification.Post("/orders/batch", handlers.BatchProcess)
	verification.Post("/orders/:id/notes", handlers.AddAuditNote)
	verification.Get("/warnings", handlers.GetWarningOrders)

	review := auth.Group("/review")
	review.Use(middleware.RoleMiddleware(models.RoleReviewer))

	review.Get("/orders", handlers.GetSettlementList)
	review.Get("/orders/:id", handlers.GetSettlementDetail)
	review.Post("/orders/:id/review", handlers.ReviewOrder)
	review.Post("/orders/:id/return", handlers.ReturnReview)
	review.Post("/orders/batch", handlers.BatchReview)
	review.Post("/orders/:id/notes", handlers.AddAuditNote)
	review.Get("/warnings", handlers.GetWarningOrders)
	review.Get("/archive", handlers.GetArchiveList)
}
