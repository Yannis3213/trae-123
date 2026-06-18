package main

import (
	"log"
	"trae-123/server/config"
	"trae-123/server/pkg/database"
	"trae-123/server/pkg/handlers"
	"trae-123/server/pkg/middleware"

	"github.com/gin-gonic/gin"
)

func main() {
	if err := database.Init(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	r := gin.Default()

	r.Use(middleware.CORS())

	api := r.Group("/api")
	{
		auth := api.Group("/auth")
		{
			auth.POST("/login", handlers.Login)
			auth.POST("/logout", middleware.Auth(), handlers.Logout)
			auth.GET("/me", middleware.Auth(), handlers.GetCurrentUser)
		}

		orders := api.Group("/orders")
		orders.Use(middleware.Auth())
		{
			orders.GET("", handlers.GetOrderList)
			orders.GET("/statistics", handlers.GetOrderStatistics)
			orders.GET("/:id", handlers.GetOrderDetail)
			orders.PUT("/:id/status", handlers.UpdateOrderStatus)
			orders.GET("/:id/attachments", handlers.GetOrderAttachments)
			orders.GET("/:id/trajectories", handlers.GetOrderTrajectories)
		}

		batch := api.Group("/batch")
		batch.Use(middleware.Auth())
		{
			batch.POST("/process", handlers.BatchProcessOrders)
			batch.GET("", handlers.GetBatchList)
			batch.GET("/:id", handlers.GetBatchDetail)
		}

		dashboard := api.Group("/dashboard")
		dashboard.Use(middleware.Auth())
		{
			dashboard.GET("/queue", handlers.GetDashboardQueue)
			dashboard.GET("/verify", handlers.VerifyQueueBeforeRefresh)
		}

		warnings := api.Group("/warnings")
		warnings.Use(middleware.Auth())
		{
			warnings.GET("", handlers.GetWarnings)
			warnings.GET("/:id", handlers.GetWarningDetail)
		}

		reviews := api.Group("/reviews")
		reviews.Use(middleware.Auth())
		{
			reviews.GET("", handlers.GetReviews)
			reviews.GET("/:id", handlers.GetReviewDetail)
		}

		compensations := api.Group("/compensations")
		compensations.Use(middleware.Auth())
		{
			compensations.GET("", handlers.GetCompensations)
			compensations.GET("/:id", handlers.GetCompensationDetail)
		}

		exceptions := api.Group("/exceptions")
		exceptions.Use(middleware.Auth())
		{
			exceptions.GET("", handlers.GetExceptionLogs)
		}
	}

	log.Printf("Server starting on %s", config.ServerPort)
	if err := r.Run(config.ServerPort); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
