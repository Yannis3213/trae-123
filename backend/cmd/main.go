package main

import (
	"log"
	"path/filepath"

	"trae-123-inspection/internal/database"
	"trae-123-inspection/internal/handlers"
	"trae-123-inspection/internal/middleware"

	"github.com/labstack/echo/v4"
)

const (
	Port         = ":8009"
	DatabasePath = "data/inspection.db"
)

func main() {
	dbPath, err := filepath.Abs(DatabasePath)
	if err != nil {
		log.Fatalf("Get database path failed: %v", err)
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Initialize database failed: %v", err)
	}
	defer database.CloseDB()

	e := echo.New()

	e.Use(middleware.CORSMiddleware())

	authHandler := handlers.NewAuthHandler()
	inspectionHandler := handlers.NewInspectionHandler()

	api := e.Group("/api")

	auth := api.Group("/auth")
	auth.POST("/login", authHandler.Login)
	auth.GET("/me", authHandler.Me, middleware.AuthMiddleware())

	orders := api.Group("/orders", middleware.AuthMiddleware())
	orders.GET("", inspectionHandler.GetList)
	orders.GET("/statistics", inspectionHandler.GetStatistics)
	orders.GET("/warnings", inspectionHandler.GetDeadlineWarnings)
	orders.POST("", inspectionHandler.Create, middleware.RoleMiddleware("registrar"))
	orders.PUT("", inspectionHandler.Update, middleware.RoleMiddleware("registrar"))
	orders.GET("/test-all", inspectionHandler.TestGetAllOrders)
	orders.GET("/:id", inspectionHandler.GetDetail)
	orders.POST("/action", inspectionHandler.Action)
	orders.POST("/batch-action", inspectionHandler.BatchAction)
	orders.POST("/records", inspectionHandler.AddRecord)
	orders.POST("/exception-causes", inspectionHandler.AddExceptionCause)
	orders.POST("/rectification-trackings", inspectionHandler.AddRectificationTracking)
	orders.POST("/attachments", inspectionHandler.AddAttachment)

	log.Printf("Server starting on port %s", Port)
	log.Printf("Frontend URL: http://localhost:3009")
	log.Printf("Backend URL: http://localhost:8009")
	log.Printf("System entry: 城市公交公司-月底集中处理线路巡检单系统")

	if err := e.Start(Port); err != nil {
		log.Fatalf("Server start failed: %v", err)
	}
}
