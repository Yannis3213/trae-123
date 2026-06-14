package main

import (
	"log"

	"knowledge-revision/routes"
	"knowledge-revision/seed"
	"knowledge-revision/utils"

	"github.com/gin-gonic/gin"
)

const (
	port   = ":8007"
	dbPath = "data/knowledge_revision.db"
)

func main() {
	if err := utils.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := seed.SeedAll(utils.GetDB()); err != nil {
		log.Fatalf("Failed to seed data: %v", err)
	}

	r := gin.Default()

	routes.SetupRoutes(r)

	log.Printf("Server starting on port %s", port)
	log.Printf("Frontend URL: http://localhost:3007")
	log.Printf("Backend URL: http://localhost:8007")

	if err := r.Run(port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
