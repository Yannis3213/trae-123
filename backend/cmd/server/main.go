package main

import (
	"fsc-backend/internal/handlers"
	"fsc-backend/internal/middleware"
	"fsc-backend/internal/seed"
	"fsc-backend/pkg/database"
	"log"

	"github.com/labstack/echo/v4"
	em "github.com/labstack/echo/v4/middleware"
)

func main() {
	database.Init()
	seed.Seed()

	e := echo.New()
	e.HideBanner = true

	e.Use(middleware.CORSMiddleware())
	e.Use(em.Logger())
	e.Use(em.Recover())

	api := e.Group("/api")

	api.POST("/login", handlers.Login)
	api.GET("/system/info", handlers.GetSystemInfo)
	api.GET("/dashboard/stats", handlers.GetDashboardStats, middleware.JWTMiddleware())

	payments := api.Group("/payments", middleware.JWTMiddleware())
	payments.GET("", handlers.GetPayments)
	payments.GET("/:id", handlers.GetPaymentDetail)
	payments.POST("/:id/assign", handlers.AssignPayment)
	payments.POST("/:id/transfer", handlers.TransferPayment)
	payments.POST("/:id/rectify/return", handlers.ReturnForRectify)
	payments.POST("/:id/rectify/submit", handlers.SubmitRectify)
	payments.POST("/:id/review", handlers.ReviewPayment)
	payments.POST("/:id/resolve-conflict", handlers.ResolveVersionConflict)

	users := api.Group("/users", middleware.JWTMiddleware())
	users.GET("", handlers.GetUsers)

	imports := api.Group("/imports", middleware.JWTMiddleware())
	imports.GET("/batches", handlers.GetImportBatches)
	imports.GET("/batches/:id", handlers.GetImportBatchDetail)
	imports.POST("/mock", handlers.MockBatchImport)

	log.Println("==========================================")
	log.Println(" 财务共享中心-批量导入后校验付款申请单系统")
	log.Println(" 后端服务启动成功: http://localhost:8007")
	log.Println("==========================================")

	e.Logger.Fatal(e.Start(":8007"))
}
