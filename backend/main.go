package main

import (
	"log"
	"repair-quote-system/config"
	"repair-quote-system/database"
	"repair-quote-system/middleware"
	"repair-quote-system/routes"

	"github.com/labstack/echo/v4"
)

func main() {
	e := echo.New()

	e.Use(middleware.CORS())

	if err := database.Init(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := database.Seed(); err != nil {
		log.Fatalf("Failed to seed database: %v", err)
	}

	routes.RegisterRoutes(e)

	log.Printf("Server starting on %s", config.BackendPort)
	if err := e.Start(config.BackendPort); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
