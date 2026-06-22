package main

import (
	"log"

	"freight-backend/config"
	"freight-backend/database"
	"freight-backend/handlers"
	"freight-backend/middleware"
	"freight-backend/models"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg := config.Load()

	if err := database.Init(cfg); err != nil {
		log.Fatalf("Database initialization failed: %v", err)
	}

	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL, "http://127.0.0.1:3005"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length", "Content-Disposition"},
		AllowCredentials: true,
	}))

	authHandler := handlers.NewAuthHandler(cfg)
	orderHandler := handlers.NewOrderHandler()

	api := r.Group("/api")
	{
		api.POST("/auth/login", authHandler.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware(cfg))
		{
			auth.GET("/auth/me", authHandler.Me)

			orders := auth.Group("/orders")
			{
				orders.GET("", orderHandler.ListOrders)
				orders.GET("/statistics", orderHandler.GetStatistics)
				orders.GET("/export", orderHandler.ExportCSV)
				orders.GET("/batch-results", orderHandler.GetBatchResults)
				orders.GET("/batch-results/:id", orderHandler.GetBatchDetail)
				orders.GET("/:id", orderHandler.GetOrder)
				orders.GET("/:id/audit-logs", orderHandler.GetAuditLogs)

				orders.POST("", middleware.RoleMiddleware(
					string(models.RoleCustomerService),
				), orderHandler.CreateOrder)

				orders.PUT("/:id/delegate", middleware.RoleMiddleware(
					string(models.RoleCustomerService),
					string(models.RoleDispatcher),
				), orderHandler.UpdateDelegate)

				orders.PUT("/:id/dispatch", middleware.RoleMiddleware(
					string(models.RoleDispatcher),
				), orderHandler.UpdateDispatch)

				orders.PUT("/:id/receipt", middleware.RoleMiddleware(
					string(models.RoleDispatcher),
					string(models.RoleOperationsMgr),
				), orderHandler.UpdateReceipt)

				orders.POST("/:id/supplement", middleware.RoleMiddleware(
					string(models.RoleCustomerService),
					string(models.RoleDispatcher),
					string(models.RoleOperationsMgr),
				), orderHandler.AddSupplement)

				orders.POST("/:id/status", orderHandler.ChangeStatus)
				orders.POST("/batch", orderHandler.BatchOperation)
			}
		}
	}

	log.Println("============================================")
	log.Println(" 货运物流公司-历史记录追溯运输订单系统")
	log.Println(" Backend Service")
	log.Println("============================================")
	log.Printf(" Server running on  http://localhost:%s", cfg.Port)
	log.Printf(" Database:         %s", cfg.DBPath)
	log.Printf(" Frontend URL:     %s", cfg.FrontendURL)
	log.Println("============================================")

	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatalf("Server start failed: %v", err)
	}
}
