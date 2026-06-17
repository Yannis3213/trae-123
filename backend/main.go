package main

import (
	"fmt"
	"log"
	"net/http"
	"os"

	"spare-parts-system/db"
	"spare-parts-system/handlers"
	"spare-parts-system/middleware"

	"github.com/go-chi/chi/v5"
)

func main() {
	os.MkdirAll("./uploads", 0755)

	database, err := db.InitDB("./data.db")
	if err != nil {
		log.Fatalf("初始化数据库失败: %v", err)
	}
	defer database.Close()

	if err := db.Migrate(database); err != nil {
		log.Fatalf("数据库迁移失败: %v", err)
	}

	if err := db.Seed(database); err != nil {
		log.Fatalf("种子数据插入失败: %v", err)
	}

	authHandler := &handlers.AuthHandler{DB: database}
	requisitionHandler := &handlers.RequisitionHandler{DB: database}
	importHandler := &handlers.ImportHandler{DB: database}
	attachmentHandler := &handlers.AttachmentHandler{DB: database, UploadDir: "./uploads"}
	summaryHandler := &handlers.SummaryHandler{DB: database}

	r := chi.NewRouter()

	r.Use(middleware.CORSMiddleware("http://localhost:3010"))

	r.Route("/api", func(r chi.Router) {
		r.Post("/auth/login", authHandler.Login)

		r.Group(func(r chi.Router) {
			r.Use(middleware.AuthMiddleware(database))

			r.Get("/auth/me", authHandler.Me)

			r.Get("/requisitions", requisitionHandler.List)
			r.Get("/requisitions/next-no", requisitionHandler.NextRequisitionNo)
			r.Get("/requisitions/{id}", requisitionHandler.Get)
			r.Post("/requisitions", requisitionHandler.Create)
			r.Put("/requisitions/{id}", requisitionHandler.Update)
			r.Put("/requisitions/{id}/correct", requisitionHandler.Correct)
			r.Post("/requisitions/{id}/action", requisitionHandler.Action)

			r.Post("/requisitions/{id}/attachments", attachmentHandler.Upload)
			r.Get("/requisitions/{id}/attachments", attachmentHandler.List)

			r.Post("/imports", importHandler.BatchImport)
			r.Get("/imports", importHandler.ListImports)
			r.Get("/imports/{id}/retries", importHandler.GetRetries)
			r.Get("/imports/{id}/audit", importHandler.GetAuditLogs)
			r.Post("/imports/{id}/retries/{rid}/retry", importHandler.RetryRecord)

			r.Get("/summaries/applications", summaryHandler.Applications)
			r.Get("/summaries/maintenance", summaryHandler.Maintenance)
			r.Get("/summaries/inventory", summaryHandler.Inventory)
			r.Get("/summaries/stats", summaryHandler.Stats)
			r.Get("/summaries/breakdown", summaryHandler.Breakdown)
		})
	})

	fmt.Println("服务启动在 http://localhost:8010")
	if err := http.ListenAndServe(":8010", r); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
