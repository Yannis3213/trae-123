package main

import (
	"fmt"
	"log"
	"path/filepath"

	"fresh-purchase-server/internal/controller"
	"fresh-purchase-server/internal/middleware"
	"fresh-purchase-server/internal/repository"
	"fresh-purchase-server/internal/service"

	"github.com/gin-gonic/gin"
)

func main() {
	dbPath := filepath.Join("data", "fresh_purchase.db")
	db, err := repository.InitDB(dbPath)
	if err != nil {
		log.Fatalf("初始化数据库失败: %v", err)
	}
	defer db.Close()

	userRepo := repository.NewUserRepo(db)
	orderRepo := repository.NewOrderRepo(db)

	authService := service.NewAuthService(userRepo, "fresh-purchase-jwt-secret-key-2026")
	orderService := service.NewOrderService(orderRepo, userRepo)

	authController := controller.NewAuthController(authService)
	orderController := controller.NewOrderController(orderService)

	r := gin.Default()
	r.Use(middleware.CORSMiddleware())

	api := r.Group("/api")
	{
		api.POST("/auth/login", authController.Login)
		api.GET("/demo/examples", orderController.GetDemoExamples)

		authGroup := api.Group("")
		authGroup.Use(middleware.AuthMiddleware(authService))
		{
			authGroup.GET("/orders", orderController.ListOrders)
			authGroup.GET("/orders/:id", orderController.GetOrderDetail)

			authGroup.POST("/orders",
				middleware.RoleMiddleware("registrar"),
				orderController.CreateOrder,
			)

			authGroup.POST("/orders/:id/action",
				middleware.RoleMiddleware("registrar", "audit_supervisor", "review_manager"),
				orderController.ActionOnOrder,
			)

			authGroup.POST("/orders/batch",
				middleware.RoleMiddleware("audit_supervisor", "review_manager"),
				orderController.BatchAction,
			)

			authGroup.POST("/orders/:id/attachments", orderController.UploadAttachment)
			authGroup.GET("/orders/:id/evidence", orderController.GetEvidence)
			authGroup.GET("/statistics", orderController.GetStatistics)
		}
	}

	addr := ":8006"
	fmt.Printf("生鲜采购单系统服务器启动于 %s\n", addr)
	if err := r.Run(addr); err != nil {
		log.Fatalf("服务器启动失败: %v", err)
	}
}
