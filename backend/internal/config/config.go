package config

import (
	"log"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	ServerPort     int
	ServerHost     string
	DBPath         string
	JWTSecret      string
	JWTExpireHours int
	FrontendURL    string
}

var AppConfig Config

func Load() {
	err := godotenv.Load()
	if err != nil {
		log.Printf("Warning: .env file not found: %v", err)
	}

	AppConfig.ServerPort = getEnvInt("SERVER_PORT", 8104)
	AppConfig.ServerHost = getEnvStr("SERVER_HOST", "0.0.0.0")
	AppConfig.DBPath = getEnvStr("DB_PATH", "./data/water_workorder.db")
	AppConfig.JWTSecret = getEnvStr("JWT_SECRET", "water-workorder-secret-key-2024")
	AppConfig.JWTExpireHours = getEnvInt("JWT_EXPIRE_HOURS", 24)
	AppConfig.FrontendURL = getEnvStr("FRONTEND_URL", "http://localhost:3104")
}

func getEnvStr(key, defaultValue string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if v := os.Getenv(key); v != "" {
		if i, err := strconv.Atoi(v); err == nil {
			return i
		}
	}
	return defaultValue
}
