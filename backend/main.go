package main

import (
	"hotel-complaint-system/config"
	"hotel-complaint-system/database"
	"hotel-complaint-system/handlers"
	"hotel-complaint-system/middleware"
	"hotel-complaint-system/models"
	"log"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg := config.Load()

	db, err := database.Init(cfg.DBPath)
	if err != nil {
		log.Fatalf("Failed to init database: %v", err)
	}

	if err := database.Seed(db); err != nil {
		log.Fatalf("Failed to seed database: %v", err)
	}

	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.CORSOrigins,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
	}))

	authHandler := handlers.NewAuthHandler(db, cfg.JWTSecret)
	complaintHandler := handlers.NewComplaintHandler(db)
	ledgerHandler := handlers.NewLedgerHandler(db)
	importHandler := handlers.NewImportHandler(db)

	api := r.Group("/api")
	{
		api.POST("/login", authHandler.Login)

		authorized := api.Group("")
		authorized.Use(middleware.AuthMiddleware(cfg.JWTSecret))
		{
			authorized.GET("/me", authHandler.Me)

			authorized.GET("/complaints", complaintHandler.List)
			authorized.GET("/complaints/:id", complaintHandler.Get)
			authorized.POST("/complaints/:id/sign", complaintHandler.Sign)
			authorized.POST("/complaints/:id/return", complaintHandler.Return)
			authorized.POST("/complaints/:id/handle", complaintHandler.Handle)
			authorized.POST("/complaints/:id/review", complaintHandler.Review)
			authorized.POST("/complaints/:id/archive", complaintHandler.Archive)
			authorized.POST("/complaints/:id/correct", complaintHandler.Correct)
			authorized.POST("/complaints/:id/attachments", complaintHandler.AddAttachment)

			authorized.GET("/ledgers", ledgerHandler.List)
			authorized.GET("/ledgers/:id", ledgerHandler.Get)

			authorized.POST("/import/batch", importHandler.BatchImport)
			authorized.GET("/import/batches", importHandler.ListBatches)
			authorized.GET("/import/batches/:id", importHandler.GetBatch)
		}
	}

	log.Printf("Server starting on port %s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}

	_ = models.Complaint{}
}
