package config

import "os"

type Config struct {
	Port          string
	DBPath        string
	JWTSecret     string
	FrontendURL   string
}

func Load() *Config {
	port := getEnv("BACKEND_PORT", "8005")
	dbPath := getEnv("DB_PATH", "./data/freight.db")
	jwtSecret := getEnv("JWT_SECRET", "freight-secret-key-2024")
	frontendURL := getEnv("FRONTEND_URL", "http://localhost:3005")

	return &Config{
		Port:        port,
		DBPath:      dbPath,
		JWTSecret:   jwtSecret,
		FrontendURL: frontendURL,
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
