package main

import (
	"garment-factory-outsourcing/database"
	"garment-factory-outsourcing/handlers"
	"garment-factory-outsourcing/middleware"
	"garment-factory-outsourcing/models"
	"garment-factory-outsourcing/routes"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
)

func main() {
	db, err := database.InitDB("./app.db")
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	err = database.CreateTables(db)
	if err != nil {
		log.Fatalf("Failed to create tables: %v", err)
	}

	err = database.SeedDemoData(db)
	if err != nil {
		log.Fatalf("Failed to seed demo data: %v", err)
	}

	m := models.NewModels(db)
	h := handlers.NewHandler(m)
	mw := middleware.NewMiddleware()

	r := chi.NewRouter()
	routes.SetupRoutes(r, h, mw)

	log.Println("Database initialized successfully")
	log.Println("Demo data loaded successfully")
	log.Println("Server starting on port 8001...")
	log.Fatal(http.ListenAndServe(":8001", r))
}
