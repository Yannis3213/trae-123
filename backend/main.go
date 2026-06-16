package main

import (
	"log"
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	"coldchain-inspection/db"
	"coldchain-inspection/handlers"
)

func main() {
	if err := db.InitDB(); err != nil {
		log.Fatalf("Failed to init DB: %v", err)
	}

	e := echo.New()
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{"http://localhost:3006"},
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, "X-User-ID", "X-User-Role", "Authorization"},
	}))

	e.GET("/api/health", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"status": "ok", "service": "coldchain-inspection"})
	})

	api := e.Group("/api")
	{
		api.POST("/login", handlers.Login)

		authorized := api.Group("")
		authorized.Use(func(next echo.HandlerFunc) echo.HandlerFunc {
			return func(c echo.Context) error {
				uid := c.Request().Header.Get("X-User-ID")
				if uid == "" {
					return c.JSON(http.StatusUnauthorized, map[string]string{"error": "未登录"})
				}
				return next(c)
			}
		})

		authorized.GET("/users", handlers.ListUsers)

		authorized.GET("/forms", handlers.ListForms)
		authorized.GET("/forms/:id", handlers.GetForm)
		authorized.POST("/forms", handlers.CreateForm)
		authorized.POST("/forms/:id/action", handlers.HandleAction)
		authorized.POST("/forms/:id/notes", handlers.AddAuditNote)
		authorized.GET("/stats", handlers.GetStats)
		authorized.GET("/export", handlers.ExportForms)

		authorized.POST("/upload", handlers.UploadAttachment)

		authorized.POST("/import", handlers.BatchImport)
		authorized.GET("/import/batches", handlers.ListImportBatches)
		authorized.GET("/import/batches/:batch_id/errors", handlers.ListImportErrors)
	}

	log.Printf("Server starting on :8006")
	e.Logger.Fatal(e.Start(":8006"))
}
