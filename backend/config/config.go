package config

import "os"

type Config struct {
	Port        string
	DBPath      string
	JWTSecret   string
	CORSOrigins []string
}

func Load() *Config {
	port := getEnv("PORT", "8009")
	dbPath := getEnv("DB_PATH", "./complaint_system.db")
	jwtSecret := getEnv("JWT_SECRET", "hotel-complaint-secret-key-2024")
	corsOrigins := []string{
		"http://localhost:3009",
		"http://127.0.0.1:3009",
	}

	return &Config{
		Port:        port,
		DBPath:      dbPath,
		JWTSecret:   jwtSecret,
		CORSOrigins: corsOrigins,
	}
}

func getEnv(key, defaultValue string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return defaultValue
}
