package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"official-doc-system/internal/database"
	"official-doc-system/internal/handlers"
	"official-doc-system/internal/middleware"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	dbPath := "./data/official_docs.db"
	if envPath := os.Getenv("DB_PATH"); envPath != "" {
		dbPath = envPath
	}

	if err := database.InitDB(dbPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	if err := seedData(); err != nil {
		log.Printf("Warning: Failed to seed data: %v", err)
	} else {
		log.Println("Seed data applied successfully")
	}

	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)

	corsOptions := cors.Options{
		AllowedOrigins:   []string{"http://localhost:3009", "http://127.0.0.1:3009"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}
	r.Use(cors.Handler(corsOptions))

	authHandler := handlers.NewAuthHandler()
	docHandler := handlers.NewDocHandler()
	importHandler := handlers.NewImportHandler()

	r.Post("/api/auth/login", authHandler.Login)

	r.Route("/api", func(r chi.Router) {
		r.Use(middleware.AuthMiddleware)

		r.Get("/auth/me", authHandler.Me)

		r.Get("/docs/stats", docHandler.Stats)
		r.Get("/docs", docHandler.List)
		r.Get("/docs/{id}", docHandler.Get)

		r.With(middleware.RoleMiddleware("supervisor")).Post("/docs/{id}/accept", docHandler.Accept)

		r.With(middleware.RoleMiddleware("reviewer")).Post("/docs/{id}/verify", docHandler.Verify)

		r.With(middleware.RoleMiddleware("clerk")).Post("/docs/{id}/correction-request", docHandler.RequestCorrection)
		r.With(middleware.RoleMiddleware("clerk")).Post("/docs/{id}/correction-submit", docHandler.SubmitCorrection)

		r.With(middleware.RoleMiddleware("supervisor")).Post("/docs/{id}/return-correction", docHandler.ReturnCorrection)

		r.Get("/import/batches", importHandler.ListBatches)
		r.Get("/import/batches/{id}", importHandler.GetBatch)

		r.Get("/audit-logs", importHandler.AuditLogs)
	})

	port := "8009"
	if envPort := os.Getenv("PORT"); envPort != "" {
		port = envPort
	}

	log.Printf("Server starting on port %s...", port)
	log.Printf("API base: http://localhost:%s/api", port)
	log.Fatal(http.ListenAndServe(":"+port, r))
}

func splitSQLStatements(sql string) []string {
	var stmts []string
	var current strings.Builder
	inSingleQuote := false
	inDoubleQuote := false
	inLineComment := false
	inBlockComment := false

	for i := 0; i < len(sql); i++ {
		ch := sql[i]

		if inLineComment {
			if ch == '\n' {
				inLineComment = false
			}
			continue
		}
		if inBlockComment {
			if ch == '*' && i+1 < len(sql) && sql[i+1] == '/' {
				inBlockComment = false
				i++
			}
			continue
		}
		if inSingleQuote {
			current.WriteByte(ch)
			if ch == '\'' {
				if i+1 < len(sql) && sql[i+1] == '\'' {
					current.WriteByte(sql[i+1])
					i++
				} else {
					inSingleQuote = false
				}
			}
			continue
		}
		if inDoubleQuote {
			current.WriteByte(ch)
			if ch == '"' {
				inDoubleQuote = false
			}
			continue
		}

		if ch == '-' && i+1 < len(sql) && sql[i+1] == '-' {
			inLineComment = true
			i++
			continue
		}
		if ch == '/' && i+1 < len(sql) && sql[i+1] == '*' {
			inBlockComment = true
			i++
			continue
		}
		if ch == '\'' {
			inSingleQuote = true
			current.WriteByte(ch)
			continue
		}
		if ch == '"' {
			inDoubleQuote = true
			current.WriteByte(ch)
			continue
		}

		if ch == ';' {
			stmt := strings.TrimSpace(current.String())
			if stmt != "" {
				stmts = append(stmts, stmt)
			}
			current.Reset()
			continue
		}

		current.WriteByte(ch)
	}

	stmt := strings.TrimSpace(current.String())
	if stmt != "" {
		stmts = append(stmts, stmt)
	}

	return stmts
}

func findSeedFile() (string, error) {
	candidates := []string{
		"../../../../seed/seed.sql",
		"../../../seed/seed.sql",
		"../../seed/seed.sql",
		"../seed/seed.sql",
		"./seed/seed.sql",
	}

	exePath, err := os.Executable()
	if err == nil {
		exeDir := filepath.Dir(exePath)
		candidates = append(candidates,
			filepath.Join(exeDir, "../../../../seed/seed.sql"),
			filepath.Join(exeDir, "../../../seed/seed.sql"),
			filepath.Join(exeDir, "../../seed/seed.sql"),
			filepath.Join(exeDir, "../seed/seed.sql"),
		)
	}

	wd, err := os.Getwd()
	if err == nil {
		candidates = append(candidates,
			filepath.Join(wd, "seed/seed.sql"),
			filepath.Join(wd, "../seed/seed.sql"),
			filepath.Join(wd, "../../seed/seed.sql"),
			filepath.Join(wd, "../../../seed/seed.sql"),
		)
	}

	for _, p := range candidates {
		absPath, _ := filepath.Abs(p)
		log.Printf("Checking seed path: %s (abs: %s)", p, absPath)
		if _, err := os.Stat(p); err == nil {
			return p, nil
		}
	}

	return "", fmt.Errorf("seed file not found in any candidate path")
}

func seedData() error {
	var docCount int
	err := database.DB.QueryRow("SELECT COUNT(*) FROM official_documents").Scan(&docCount)
	if err != nil {
		return fmt.Errorf("failed to check documents: %w", err)
	}
	if docCount > 0 {
		log.Println("Data already seeded, skipping...")
		return nil
	}

	seedPath, err := findSeedFile()
	if err != nil {
		log.Printf("Warning: %v, will create demo users only", err)
	} else {
		log.Printf("Using seed file: %s", seedPath)

		seedSQL, err := os.ReadFile(seedPath)
		if err != nil {
			return fmt.Errorf("failed to read seed file: %w", err)
		}

		seedStr := string(seedSQL)
		stmts := splitSQLStatements(seedStr)
		log.Printf("Found %d SQL statements in seed file", len(stmts))

		successCount := 0
		for i, stmt := range stmts {
			stmt = strings.TrimSpace(stmt)
			if stmt == "" {
				continue
			}
			if _, err := database.DB.Exec(stmt); err != nil {
				log.Printf("Warning: seed statement %d failed: %v", i+1, err)
			} else {
				successCount++
			}
		}
		log.Printf("Seed: %d statements executed successfully", successCount)
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("failed to hash password: %w", err)
	}

	users := []struct {
		id       int64
		username string
		name     string
		role     string
	}{
		{1, "clerk", "张登记", "clerk"},
		{2, "supervisor", "李主管", "supervisor"},
		{3, "reviewer", "王复核", "reviewer"},
	}

	for _, u := range users {
		_, err := database.DB.Exec(
			"INSERT OR REPLACE INTO users (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)",
			u.id, u.username, string(hashedPassword), u.name, u.role,
		)
		if err != nil {
			log.Printf("Warning: failed to create user %s: %v", u.username, err)
		}
	}

	log.Println("Demo users created (password: password123)")
	return nil
}
