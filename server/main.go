package main

import (
	"fmt"
	"log"
	"os"
	"path/filepath"

	"park-investment-center/database"
	"park-investment-center/handler"
	"park-investment-center/middleware"

	"github.com/labstack/echo/v4"
)

func main() {
	execPath, _ := os.Executable()
	projectRoot := filepath.Dir(execPath)
	dbPath := filepath.Join(projectRoot, "data", "park.db")

	if _, err := os.Stat(dbPath); os.IsNotExist(err) {
		workDir, _ := os.Getwd()
		dbPath = filepath.Join(workDir, "data", "park.db")
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("初始化数据库失败: %v", err)
	}
	fmt.Printf("数据库已初始化: %s\n", dbPath)

	e := echo.New()
	e.HideBanner = true

	e.Use(middleware.CORSWithPort("http://localhost:3001"))
	e.Use(middleware.ExtractUser)

	api := e.Group("/api")

	api.POST("/auth/login", handler.Login)
	api.GET("/auth/me", handler.GetCurrentUser)

	orders := api.Group("/orders")
	orders.GET("", handler.ListOrders)
	orders.POST("", handler.CreateOrder)
	orders.GET("/stats", handler.GetStats)
	orders.GET("/:id", handler.GetOrder)
	orders.PUT("/:id/status", handler.TransitionOrderStatus)
	orders.PUT("/:id/correct", handler.CorrectOrder)
	orders.GET("/:id/audit-trail", handler.GetOrderAuditTrail)
	orders.GET("/:id/ledger", handler.GetOfflineLedger)

	batches := api.Group("/batches")
	batches.GET("", handler.ListBatchImports)
	batches.POST("", handler.BatchImport)
	batches.GET("/:id", handler.GetBatchImport)

	addr := ":8001"
	fmt.Printf("园区招商中心-企业服务单校验系统 后端启动于 http://localhost%s\n", addr)
	e.Logger.Fatal(e.Start(addr))
}
