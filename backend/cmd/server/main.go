package main

import (
	"log"
	"net/http"
	"os"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"
	"xfjyz-inspection/internal/database"
	"xfjyz-inspection/internal/handlers"
	"xfjyz-inspection/internal/middleware"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("未找到 .env 文件，使用环境变量或默认值")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8010"
	}
	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:3010"
	}

	if err := database.InitDB(); err != nil {
		log.Fatalf("数据库初始化失败: %v", err)
	}
	defer database.CloseDB()

	if err := database.SeedData(); err != nil {
		log.Printf("演示数据初始化警告: %v", err)
	}

	r := chi.NewRouter()
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{frontendURL, "http://localhost:3010"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Post("/api/login", handlers.LoginHandler)

	r.Route("/api", func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/me", handlers.CurrentUserHandler)
		r.Post("/switch-role", handlers.SwitchRoleHandler)
		r.Get("/users", handlers.ListUsersHandler)

		r.Get("/statistics", handlers.StatisticsHandler)

		r.Route("/orders", func(r chi.Router) {
			r.Get("/", handlers.ListOrdersHandler)
			r.Post("/", handlers.CreateOrderHandler)
			r.Get("/{id}", handlers.GetOrderHandler)
			r.Post("/process", handlers.ProcessOrderHandler)
			r.Post("/batch-process", handlers.BatchProcessHandler)
			r.Post("/import", handlers.ImportHandler)
			r.Post("/{id}/correct/{module}", handlers.CorrectModuleHandler)
			r.Post("/{id}/audit-note", handlers.AddAuditNoteHandler)
			r.Post("/{id}/upload", handlers.UploadAttachmentHandler)
		})

		r.Get("/batches", handlers.ListBatchesHandler)
	})

	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok","service":"xfjyz-inspection","port":"` + port + `"}`))
	})

	log.Printf("消防救援站-批量导入后校验器材巡检单系统 后端服务启动")
	log.Printf("监听端口: %s", port)
	log.Printf("前端地址: %s", frontendURL)
	log.Printf("API 健康检查: http://localhost:%s/api/health", port)

	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
