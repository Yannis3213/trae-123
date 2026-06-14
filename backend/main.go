package main

import (
	"log"
	"net/http"
	"os"

	"after-sales-backend/db"
	"after-sales-backend/routes"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

const (
	FrontendPort = "3008"
	BackendPort  = "8008"
)

func main() {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/after_sales.db"
	}

	if err := db.Init(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	e := echo.New()

	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{
			"http://localhost:" + FrontendPort,
			"http://127.0.0.1:" + FrontendPort,
			"http://0.0.0.0:" + FrontendPort,
		},
		AllowMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodDelete,
			http.MethodOptions,
		},
		AllowHeaders: []string{
			"Content-Type",
			"X-User-Id",
			"X-User-Role",
			"X-User-Token",
			"Authorization",
		},
		AllowCredentials: true,
	}))

	e.GET("/api/health", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]interface{}{
			"code":    0,
			"message": "ok",
			"data": map[string]string{
				"status":       "running",
				"frontendPort": FrontendPort,
				"backendPort":  BackendPort,
			},
		})
	})

	routes.Register(e)

	log.Printf("Backend server starting on port %s...", BackendPort)
	log.Printf("Frontend should run on port %s", FrontendPort)
	log.Printf("CORS whitelist: http://localhost:%s", FrontendPort)
	log.Printf("Database: %s", dbPath)

	if err := e.Start("0.0.0.0:" + BackendPort); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
