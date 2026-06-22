package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	dbpkg "travel-agency-system/internal/db"
	h "travel-agency-system/internal/handlers"
	mw "travel-agency-system/internal/middleware"
)

const (
	port   = "8004"
	dbName = "data/travel_agency.db"
)

func main() {
	dbPath, _ := filepath.Abs(dbName)
	if err := dbpkg.InitDB(dbPath); err != nil {
		log.Fatalf("初始化数据库失败: %v", err)
	}
	defer dbpkg.DB.Close()

	if err := dbpkg.SeedDemoData(); err != nil {
		log.Printf("Seed数据填充失败: %v", err)
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(mw.SetupCORS())

	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"service":"travel-agency-system","status":"ok","port":%s,"time":"%s"}`,
			port, time.Now().Format(time.RFC3339))
	})

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		fmt.Fprintf(w, `{"status":"ok","db":"connected"}`)
	})

	h.RegisterRoutes(r)

	addr := ":" + port
	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("🟢 旅行社-历史记录追溯旅游订单系统 后端启动")
		log.Printf("   地址: http://localhost:%s", port)
		log.Printf("   健康: http://localhost:%s/health", port)
		log.Printf("   数据库: %s", dbPath)
		log.Printf("   CORS白名单: http://localhost:3004, http://127.0.0.1:3004")
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("启动失败: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("正在关闭服务...")

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("强制关闭: %v", err)
	}
	log.Println("服务已停止")
}
