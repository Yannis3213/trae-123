package main

import (
	"log"
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	dbpkg "library-trace/internal/db"
	hdl "library-trace/internal/handler"
	mw "library-trace/internal/middleware"
	"library-trace/internal/model"
)

const (
	FRONTEND_PORT = "3002"
	BACKEND_PORT  = "8002"
)

func main() {
	if err := dbpkg.InitDB("./library_trace.db"); err != nil {
		log.Fatalf("SQLite init failed: %v", err)
	}

	e := echo.New()
	e.HideBanner = true

	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{
			"http://localhost:" + FRONTEND_PORT,
			"http://127.0.0.1:" + FRONTEND_PORT,
		},
		AllowMethods:     []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodOptions},
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
		AllowCredentials: true,
	}))

	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	api := e.Group("/api")

	api.POST("/login", hdl.Login)

	auth := api.Group("")
	auth.Use(mw.AuthMiddleware())

	auth.GET("/me", hdl.Me)

	auth.GET("/borrow-stats", hdl.GetStats)

	auth.GET("/borrow-records", hdl.ListBorrowRecords)
	auth.GET("/borrow-records/:id", hdl.GetBorrowRecord)
	auth.GET("/borrow-records/:id/audit-trails", hdl.ListAuditTrails)

	registrar := auth.Group("")
	registrar.Use(mw.RoleMiddleware(model.RoleRegistrar))
	registrar.POST("/borrow-records", hdl.CreateBorrowRecord)
	registrar.POST("/borrow-records/request-correct", hdl.RequestCorrect)
	registrar.POST("/borrow-records/correct", hdl.Correct)

	reviewer := auth.Group("")
	reviewer.Use(mw.RoleMiddleware(model.RoleReviewer))
	reviewer.POST("/borrow-records/process", hdl.Process)

	archivist := auth.Group("")
	archivist.Use(mw.RoleMiddleware(model.RoleArchivist))
	archivist.POST("/borrow-records/recheck", hdl.Recheck)
	archivist.POST("/borrow-records/archive", hdl.Archive)

	auth.GET("/borrow-trace", hdl.TraceHistory)

	log.Printf("图书馆-历史记录追溯借阅记录系统 后端启动于 :%s", BACKEND_PORT)
	log.Printf("CORS 白名单: http://localhost:%s", FRONTEND_PORT)
	e.Logger.Fatal(e.Start(":" + BACKEND_PORT))
}
