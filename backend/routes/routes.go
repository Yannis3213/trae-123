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
	api.Get("/attachment-categories", handlers.GetAttachmentCategories)
	api.Post("/seed", handlers.InitSeedData)

	auth := api.Group("")
	auth.Use(middleware.AuthMiddleware())

	auth.Get("/user/current", handlers.GetCurrentUser)

	auth.Get("/orders/:id/attachments", handlers.GetOrderAttachments)
	auth.Post("/orders/:id/attachments", handlers.UploadAttachment)
	auth.Delete("/orders/:id/attachments/:attId", handlers.DeleteAttachment)
	auth.Post("/orders/:id/exceptions/:excId/resolve", handlers.ResolveException)
	auth.Post("/orders/:id/notes", handlers.AddAuditNote)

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
	verification.Get("/warnings", handlers.GetWarningOrders)

	review := auth.Group("/review")
	review.Use(middleware.RoleMiddleware(models.RoleReviewer))

	review.Get("/orders", handlers.GetSettlementList)
	review.Get("/orders/:id", handlers.GetSettlementDetail)
	review.Post("/orders/:id/review", handlers.ReviewOrder)
	review.Post("/orders/:id/return", handlers.ReturnReview)
	review.Post("/orders/batch", handlers.BatchReview)
	review.Get("/warnings", handlers.GetWarningOrders)
	review.Get("/archive", handlers.GetArchiveList)
}
