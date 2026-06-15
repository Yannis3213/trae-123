package main

import (
	"log"
	"trae-123/backend/database"
	"trae-123/backend/handlers"
	"trae-123/backend/middleware"
	"trae-123/backend/seed"

	"github.com/gin-gonic/gin"
)

func main() {
	database.Init()
	seed.Seed()

	r := gin.Default()

	r.Use(middleware.CORSMiddleware())

	api := r.Group("/api")
	{
		api.POST("/login", handlers.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware())
		{
			auth.GET("/user", handlers.GetCurrentUser)
			auth.GET("/users", handlers.GetUsersByRole)

			orders := auth.Group("/orders")
			{
				orders.GET("", handlers.GetOrderList)
				orders.GET("/:id", handlers.GetOrderDetail)
				orders.POST("", handlers.CreateOrder)
				orders.POST("/process", handlers.ProcessOrder)
				orders.POST("/batch", handlers.BatchProcessOrders)
				orders.POST("/node", handlers.ProcessNode)
				orders.GET("/:id/records", handlers.GetProcessRecords)
				orders.GET("/:id/audit", handlers.GetAuditNotes)
			}

			auth.GET("/records", handlers.GetAllProcessRecords)
			auth.GET("/statistics", handlers.GetStatistics)
			auth.GET("/warnings", handlers.GetWarningQueue)
		}
	}

	log.Println("Server starting on port 8006...")
	if err := r.Run(":8006"); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
