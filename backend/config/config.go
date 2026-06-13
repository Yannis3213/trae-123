package config

import (
	"os"
	"path/filepath"
)

type Config struct {
	ServerPort  string
	FrontendURL string
	DBPath      string
	JWTSecret   string
}

func LoadConfig() *Config {
	execPath, err := os.Executable()
	if err != nil {
		execPath = "."
	}
	baseDir := filepath.Dir(execPath)
	if filepath.Base(baseDir) == "bin" {
		baseDir = filepath.Dir(baseDir)
	}

	dbPath := filepath.Join(baseDir, "data", "traceability.db")
	dataDir := filepath.Dir(dbPath)
	os.MkdirAll(dataDir, 0755)

	return &Config{
		ServerPort:  "8109",
		FrontendURL: "http://localhost:3109",
		DBPath:      dbPath,
		JWTSecret:   "traceability-secret-key-2024",
	}
}
