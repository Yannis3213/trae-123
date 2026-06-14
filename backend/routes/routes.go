package routes

import (
	"knowledge-revision/handlers"
	"knowledge-revision/middleware"
	"knowledge-revision/models"

	"github.com/gin-gonic/gin"
)

func SetupRoutes(r *gin.Engine) {
	r.Use(middleware.CORSMiddleware())

	api := r.Group("/api")
	{
		auth := api.Group("")
		{
			auth.POST("/login", handlers.Login)
			auth.POST("/logout", handlers.Logout)

			auth.GET("/user/info", middleware.AuthMiddleware(), handlers.GetCurrentUserInfo)
		}

		revisions := api.Group("/revisions")
		revisions.Use(middleware.AuthMiddleware())
		{
			revisions.GET("", handlers.GetRevisionList)
			revisions.GET("/:id", handlers.GetRevisionDetail)
			revisions.POST("", middleware.RoleMiddleware(string(models.RoleQualitySupervisor)), handlers.CreateRevision)

			revisions.POST("/:id/dispatch", handlers.DispatchRevision)
			revisions.POST("/:id/submit-feedback", handlers.SubmitFeedback)
			revisions.POST("/:id/submit-revision", handlers.SubmitRevision)
			revisions.POST("/:id/confirm", handlers.ConfirmRevision)
			revisions.POST("/:id/return", handlers.ReturnRevision)
			revisions.POST("/:id/supplement", handlers.SupplementField)

			revisions.GET("/:id/records", handlers.GetProcessingRecords)
			revisions.GET("/:id/audit-logs", handlers.GetAuditLogs)
		}

		batch := api.Group("/batch")
		batch.Use(middleware.AuthMiddleware())
		{
			batch.GET("", handlers.GetBatchList)
			batch.GET("/:batchNo", handlers.GetBatchDetail)
			batch.POST("/import", handlers.BatchImport)
			batch.POST("/update", handlers.BatchUpdateStatus)
			batch.POST("/items/:itemId/retry", handlers.RetryBatchItem)
		}

		exceptions := api.Group("/exceptions")
		exceptions.Use(middleware.AuthMiddleware())
		{
			exceptions.GET("", handlers.GetExceptionLogs)
		}
	}
}
