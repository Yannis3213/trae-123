package main

import (
	"k12-assessment/handlers"
	"k12-assessment/middleware"
	"k12-assessment/utils"
	"log"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	utils.InitDB()
	utils.SeedData()

	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://localhost:3006", "http://127.0.0.1:3006"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		AllowCredentials: true,
	}))

	api := r.Group("/api")
	{
		api.POST("/login", handlers.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware())
		{
			auth.GET("/user", handlers.GetCurrentUser)

			assessments := auth.Group("/assessments")
			{
				assessments.GET("", handlers.GetAssessments)
				assessments.GET("/stats", handlers.GetAssessmentStats)
				assessments.GET("/:id", handlers.GetAssessmentDetail)

				teacher := assessments.Group("")
				teacher.Use(middleware.RoleMiddleware("teacher", "admin"))
				{
					teacher.POST("", handlers.CreateAssessment)
					teacher.PUT("/:id", handlers.UpdateAssessment)
					teacher.DELETE("/:id", handlers.DeleteAssessment)
				}

				handle := assessments.Group("")
				handle.Use(middleware.RoleMiddleware("homeroom", "principal", "admin"))
				{
					handle.POST("/:id/handle", handlers.HandleAssessment)
					handle.POST("/batch", handlers.BatchHandleAssessments)
				}
			}

			attachments := auth.Group("/attachments")
			{
				attachments.GET("/by-assessment/:assessment_id", handlers.GetAttachments)
				attachments.POST("/by-assessment/:assessment_id", handlers.CreateAttachment)
				attachments.DELETE("/item/:id", handlers.DeleteAttachment)
			}
		}
	}

	log.Println("Server starting on port 8006...")
	r.Run(":8006")
}
