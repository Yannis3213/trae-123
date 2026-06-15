package main

import (
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"invoice-system/database"
	"invoice-system/handlers"
	appMiddleware "invoice-system/middleware"
)

const (
	port         = ":8007"
	dbPath       = "./data/invoice.db"
	frontendPort = "3007"
)

func main() {
	if err := database.EnsureDataDir(); err != nil {
		log.Fatalf("Failed to create data directory: %v", err)
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.CloseDB()

	e := echo.New()

	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(corsMiddleware())

	e.GET("/health", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{
			"status": "ok",
		})
	})

	api := e.Group("/api")

	api.POST("/login", handlers.Login)
	api.GET("/users", handlers.GetUserList)

	auth := api.Group("")
	auth.Use(appMiddleware.AuthMiddleware())

	auth.GET("/user/me", handlers.GetCurrentUserInfo)

	auth.GET("/invoices", handlers.GetInvoiceList)
	auth.GET("/invoices/:id", handlers.GetInvoiceDetail)
	auth.POST("/invoices/:id/review", handlers.ReviewInvoice)
	auth.POST("/invoices/:id/archive", handlers.ArchiveInvoice)
	auth.POST("/invoices/:id/return", handlers.ReturnInvoice)
	auth.POST("/invoices/:id/resubmit", handlers.ResubmitInvoice)
	auth.POST("/invoices/:id/supplement", handlers.SupplementMaterials)
	auth.POST("/invoices/batch-review", handlers.BatchReview)
	auth.POST("/invoices/:id/audit-remark", handlers.AddAuditRemark)

	auth.GET("/due-warning", handlers.GetDueWarning)
	auth.GET("/statistics", handlers.GetStatistics)

	log.Printf("Server starting on port %s", port)
	log.Printf("Database: %s", dbPath)
	if err := e.Start(port); err != nil && err != http.ErrServerClosed {
		log.Fatalf("Failed to start server: %v", err)
	}
}

func corsMiddleware() echo.MiddlewareFunc {
	allowedOrigins := getCORSOrigins()

	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			origin := c.Request().Header.Get("Origin")

			if origin != "" {
				allowed := false
				for _, ao := range allowedOrigins {
					if origin == ao || strings.HasPrefix(origin, ao) {
						allowed = true
						break
					}
				}

				if allowed {
					c.Response().Header().Set("Access-Control-Allow-Origin", origin)
					c.Response().Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
					c.Response().Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-User-Username, X-User-Role, X-User-Name")
					c.Response().Header().Set("Access-Control-Allow-Credentials", "true")
				}
			}

			if c.Request().Method == http.MethodOptions {
				return c.NoContent(http.StatusNoContent)
			}

			return next(c)
		}
	}
}

func getCORSOrigins() []string {
	envOrigins := os.Getenv("CORS_ORIGINS")
	if envOrigins != "" {
		return strings.Split(envOrigins, ",")
	}

	return []string{
		"http://localhost:" + frontendPort,
		"http://127.0.0.1:" + frontendPort,
	}
}
