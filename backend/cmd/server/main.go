package main

import (
	"log"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"pr-team-system/internal/database"
	"pr-team-system/internal/handlers"
	"pr-team-system/internal/middleware"
)

func main() {
	if err := database.InitDB(); err != nil {
		log.Fatalf("数据库初始化失败: %v", err)
	}
	defer database.CloseDB()

	gin.SetMode(gin.ReleaseMode)
	r := gin.Default()

	corsConfig := cors.Config{
		AllowOrigins:     []string{"http://localhost:3009", "http://127.0.0.1:3009"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
	}
	r.Use(cors.New(corsConfig))

	api := r.Group("/api")
	{
		api.POST("/auth/login", handlers.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware())
		{
			auth.GET("/auth/me", handlers.GetCurrentUser)

			clues := auth.Group("/clues")
			{
				clues.GET("", handlers.ListClues)
				clues.GET("/:id", handlers.GetClue)
				clues.POST("", middleware.RoleMiddleware("registrar"), handlers.CreateClue)
				clues.PUT("/:id/status", middleware.RoleMiddleware("registrar", "auditor"), handlers.UpdateClueStatus)
			}

			judgments := auth.Group("/judgments")
			{
				judgments.GET("", handlers.ListJudgments)
				judgments.GET("/:id", handlers.GetJudgment)
				judgments.POST("", middleware.RoleMiddleware("auditor"), handlers.CreateJudgment)
				judgments.PUT("/:id/status", middleware.RoleMiddleware("auditor"), handlers.UpdateJudgmentStatus)
			}

			forms := auth.Group("/forms")
			{
				forms.GET("", handlers.ListDisposalForms)
				forms.GET("/stats", handlers.GetStats)
				forms.GET("/month-end-queue", handlers.GetMonthEndQueue)
				forms.GET("/audit-trails", handlers.ListAuditTrails)
				forms.GET("/:id", handlers.GetDisposalForm)
				forms.POST("", middleware.RoleMiddleware("registrar"), handlers.CreateDisposalForm)
				forms.POST("/process", handlers.ProcessDisposalForm)
				forms.POST("/batch", handlers.BatchProcessForms)
				forms.POST("/attachments", handlers.AddAttachment)
			}
		}
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8009"
	}

	log.Printf("公关传播团队-月底集中处理舆情处置单系统 API 启动成功: http://localhost:%s", port)
	log.Printf("CORS 白名单: http://localhost:3009, http://127.0.0.1:3009")
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
