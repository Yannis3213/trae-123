package main

import (
	"flag"
	"log"
	"net/http"
	"os"

	"mediaplan-system/internal/database"
	"mediaplan-system/internal/handlers"
	"mediaplan-system/internal/middleware"
	"mediaplan-system/internal/seed"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	var seedFlag bool
	var dbPath string
	var port string

	flag.BoolVar(&seedFlag, "seed", false, "是否初始化种子数据")
	flag.StringVar(&dbPath, "db", "./data.db", "SQLite数据库文件路径")
	flag.StringVar(&port, "port", "8001", "服务端口")
	flag.Parse()

	if _, err := os.Stat(dbPath); os.IsNotExist(err) {
		seedFlag = true
	}

	database.Init(dbPath)
	if seedFlag {
		seed.SeedData(database.DB)
	}

	r := chi.NewRouter()
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3001"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Post("/api/auth/login", handlers.Login)

	r.Route("/api", func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/auth/me", handlers.GetCurrentUser)
		r.Get("/users", handlers.ListUsers)

		r.Get("/stats", handlers.GetStats)
		r.Get("/plan-summaries", handlers.GetPlanSummaries)
		r.Get("/media-plans", handlers.ListMediaPlans)
		r.Post("/media-plans", handlers.CreateMediaPlan)
		r.Get("/media-plans/{id}", handlers.GetMediaPlan)

		r.Post("/media-plans/{id}/dispatch", handlers.DispatchPlan)
		r.Post("/media-plans/{id}/process", handlers.ProcessPlan)
		r.Post("/media-plans/{id}/correction", handlers.SubmitCorrection)
		r.Post("/media-plans/{id}/reprocess", handlers.ReProcessPlan)
		r.Post("/media-plans/{id}/review/{action}", handlers.ReviewPlan)
		r.Post("/media-plans/batch-dispatch", handlers.BatchDispatch)

		r.Get("/schedules/{planId}", handlers.GetScheduleDetail)
		r.Get("/budgets/{planId}", handlers.GetBudgetDetail)
		r.Get("/effects/{planId}", handlers.GetEffectDetail)
	})

	log.Printf("Media Plan System server starting on port %s...", port)
	log.Printf("Database: %s", dbPath)
	log.Printf("Frontend CORS origin: http://localhost:3001")
	log.Fatal(http.ListenAndServe(":"+port, r))
}
