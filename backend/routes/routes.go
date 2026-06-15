package routes

import (
	"repair-quote-system/handlers"
	"repair-quote-system/middleware"

	"github.com/labstack/echo/v4"
)

func RegisterRoutes(e *echo.Echo) {
	e.GET("/health", func(c echo.Context) error {
		return c.JSON(200, map[string]string{"status": "ok"})
	})

	api := e.Group("/api")
	api.POST("/login", handlers.Login)

	protected := api.Group("")
	protected.Use(middleware.Auth())
	{
		protected.GET("/me", handlers.GetMe)
		protected.POST("/logout", handlers.Logout)

		quotes := protected.Group("/quotes")
		{
			quotes.GET("", handlers.ListQuotes)
			quotes.GET("/statistics", handlers.GetStatistics)
			quotes.GET("/:id", handlers.GetQuote)
			quotes.POST("", handlers.CreateQuote)
			quotes.PUT("/:id", handlers.UpdateQuote)
			quotes.PUT("/:id/actual-amount", handlers.UpdateActualAmount)
			quotes.POST("/:id/transition", handlers.TransitionQuote)
			quotes.POST("/batch-transition", handlers.BatchTransitionQuotes)
			quotes.POST("/:id/attachments", handlers.UploadAttachment)
			quotes.DELETE("/:id/attachments/:attachment_id", handlers.DeleteAttachment)
			quotes.GET("/:id/records", handlers.GetQuoteRecords)
			quotes.POST("/import", handlers.ImportQuotes)
		}
	}
}
