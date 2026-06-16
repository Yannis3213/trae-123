package main

import (
	"log"

	"backend/database"
	"backend/handlers"
	"backend/middleware"

	"github.com/gin-gonic/gin"
)

func main() {
	if err := database.InitDB(); err != nil {
		log.Fatalf("数据库初始化失败: %v", err)
	}
	defer database.DB.Close()

	r := gin.Default()
	r.Use(middleware.CORSMiddleware())

	api := r.Group("/api")
	{
		api.POST("/auth/login", handlers.Login)

		protected := api.Group("")
		protected.Use(middleware.AuthMiddleware())
		{
			protected.GET("/users/me", handlers.GetCurrentUser)

			forms := protected.Group("/appointment-forms")
			{
				forms.POST("", handlers.CreateForm)
				forms.GET("", handlers.ListForms)
				forms.GET("/expiry-warnings", handlers.GetExpiryWarnings)
				forms.POST("/batch", handlers.BatchOperation)
				forms.GET("/:id", handlers.GetForm)
				forms.PUT("/:id", handlers.UpdateForm)
				forms.PUT("/:id/status", handlers.UpdateStatus)
				forms.DELETE("/:id", handlers.DeleteForm)
			}
		}
	}

	log.Println("服务启动在端口 8010...")
	if err := r.Run(":8010"); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
