package config

type Config struct {
	ServerPort  string
	FrontendURL string
	DBPath      string
	JWTSecret   string
}

func LoadConfig() *Config {
	return &Config{
		ServerPort:  "8109",
		FrontendURL: "http://localhost:3109",
		DBPath:      "./data/traceability.db",
		JWTSecret:   "traceability-secret-key-2024",
	}
}
