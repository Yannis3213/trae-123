package main

import (
	"fmt"
	"log"
	"os"
	"regexp"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

const (
	FrontendPort = "3010"
	BackendPort  = "8010"
)

func main() {
	logFile, err := os.OpenFile("server.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err == nil {
		gin.DefaultWriter = logFile
		gin.DefaultErrorWriter = logFile
	}

	InitDB()
	defer DB.Close()

	r := gin.Default()

	localPortPattern := regexp.MustCompile(`^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0):(3\d{3}|8080)(/.*)?$`)

	corsConfig := cors.DefaultConfig()
	corsConfig.AllowOriginFunc = func(origin string) bool {
		return localPortPattern.MatchString(origin)
	}
	corsConfig.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
	corsConfig.AllowHeaders = []string{"Origin", "Content-Type", "Authorization", "Accept", "X-Requested-With"}
	corsConfig.AllowCredentials = true
	corsConfig.ExposeHeaders = []string{"Content-Length", "Content-Disposition"}
	r.Use(cors.New(corsConfig))

	r.GET("/api/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "port": BackendPort})
	})

	api := r.Group("/api")
	{
		AuthRoutes(api)
		MemberRoutes(api)
		ServiceOrderRoutes(api)
		ImportRoutes(api)
		TrackRoutes(api)
		AttachmentRoutes(api)
		EvidenceRoutes(api)
		StatisticsRoutes(api)
	}

	log.Printf("Starting server on port %s...", BackendPort)
	log.Printf("CORS allowed origins: http://localhost:%s", FrontendPort)
	err = r.Run(fmt.Sprintf(":%s", BackendPort))
	if err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
