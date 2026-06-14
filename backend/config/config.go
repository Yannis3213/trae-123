package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	Port       int
	DBPath     string
	JWTSecret  string
	TokenTTL   int
	CORSOrigin string
}

var AppConfig Config

func Load() error {
	_ = godotenv.Load()

	port, _ := strconv.Atoi(getEnv("PORT", "8108"))
	tokenTTL, _ := strconv.Atoi(getEnv("TOKEN_TTL", "86400"))

	AppConfig = Config{
		Port:       port,
		DBPath:     getEnv("DB_PATH", "./charging_station.db"),
		JWTSecret:  getEnv("JWT_SECRET", "charging-station-jwt-secret-2024"),
		TokenTTL:   tokenTTL,
		CORSOrigin: getEnv("CORS_ORIGIN", "http://localhost:3108"),
	}

	return nil
}

func getEnv(key, defaultValue string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return defaultValue
}
