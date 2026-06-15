package main

import (
	"fmt"
	"log"
	"os"
	"path/filepath"

	"pest-control-system/internal/controller"
	"pest-control-system/internal/middleware"
	"pest-control-system/internal/repository"
	"pest-control-system/internal/service"

	"github.com/labstack/echo/v4"
	echoMiddleware "github.com/labstack/echo/v4/middleware"
)

func main() {
	wd, err := os.Getwd()
	if err != nil {
		log.Fatal("获取工作目录失败:", err)
	}
	dataDir := filepath.Join(wd, "..", "data")
	os.MkdirAll(dataDir, 0755)
	dbPath := filepath.Join(dataDir, "pest_control.db")

	dbPathAbs, err := filepath.Abs(dbPath)
	if err != nil {
		log.Fatal("解析数据库路径失败:", err)
	}

	fmt.Printf("数据库路径: %s\n", dbPathAbs)

	repo, err := repository.InitDB(dbPathAbs)
	if err != nil {
		log.Fatal("初始化数据库失败:", err)
	}
	defer repo.DB.Close()

	if repo.IsEmpty() {
		fmt.Println("数据库为空，正在填充种子数据...")
		if err := repo.SeedData(); err != nil {
			log.Fatal("填充种子数据失败:", err)
		}
		fmt.Println("种子数据填充完成！")
	}

	svc := service.NewService(repo)
	ctrl := controller.NewController(svc)

	e := echo.New()
	e.HideBanner = false

	e.Use(echoMiddleware.Logger())
	e.Use(echoMiddleware.Recover())
	e.Use(echoMiddleware.CORSWithConfig(echoMiddleware.CORSConfig{
		AllowOrigins:     []string{"http://localhost:3009"},
		AllowMethods:     []string{echo.GET, echo.POST, echo.PUT, echo.DELETE, echo.OPTIONS},
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
		AllowCredentials: true,
	}))

	e.POST("/api/login", ctrl.Login)

	api := e.Group("/api", middleware.JWTAuth())
	api.GET("/forms", ctrl.ListForms)
	api.GET("/forms/:id", ctrl.GetForm)
	api.POST("/forms", ctrl.CreateForm)
	api.PUT("/forms/:id/advance", ctrl.AdvanceForm)
	api.POST("/forms/:id/supplement", ctrl.SupplementForm)
	api.PUT("/forms/:id/exception", ctrl.MarkException)
	api.POST("/forms/batch", ctrl.BatchAdvance)
	api.GET("/forms/:id/timeline", ctrl.GetTimeline)
	api.GET("/forms/:id/audit", ctrl.GetAuditNotes)
	api.POST("/forms/:id/audit", ctrl.AddAuditNote)

	addr := ":8009"
	fmt.Printf("病虫害防治系统后端服务启动于 http://localhost%s\n", addr)
	if err := e.Start(addr); err != nil {
		log.Fatal("服务启动失败:", err)
	}
}
