package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	AppEnv                string
	HTTPAddr              string
	DatabaseURL           string
	CORSAllowedOrigins    []string
	CookieDomain          string
	CookieSecure          bool
	SessionTTL            time.Duration
	TelegramBotToken      string
	TelegramChatID        string
	TelegramWebhookSecret string
}

func Load() (Config, error) {
	cfg := Config{
		AppEnv:                getenv("APP_ENV", "development"),
		HTTPAddr:              getenv("HTTP_ADDR", ":8080"),
		DatabaseURL:           strings.TrimSpace(os.Getenv("DATABASE_URL")),
		CookieDomain:          strings.TrimSpace(os.Getenv("COOKIE_DOMAIN")),
		TelegramBotToken:      strings.TrimSpace(os.Getenv("TELEGRAM_BOT_TOKEN")),
		TelegramChatID:        strings.TrimSpace(os.Getenv("TELEGRAM_CHAT_ID")),
		TelegramWebhookSecret: strings.TrimSpace(os.Getenv("TELEGRAM_WEBHOOK_SECRET")),
	}

	if cfg.DatabaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required")
	}

	origins := strings.Split(getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000"), ",")
	for _, origin := range origins {
		origin = strings.TrimSpace(origin)
		if origin != "" {
			cfg.CORSAllowedOrigins = append(cfg.CORSAllowedOrigins, origin)
		}
	}
	if len(cfg.CORSAllowedOrigins) == 0 {
		return Config{}, fmt.Errorf("CORS_ALLOWED_ORIGINS must contain at least one origin")
	}
	if cfg.AppEnv == "production" {
		for _, origin := range cfg.CORSAllowedOrigins {
			if origin == "*" {
				return Config{}, fmt.Errorf("CORS_ALLOWED_ORIGINS cannot contain '*' in production")
			}
		}
	}

	cookieSecure := strings.TrimSpace(os.Getenv("COOKIE_SECURE"))
	if cookieSecure == "" {
		cfg.CookieSecure = cfg.AppEnv == "production"
	} else {
		parsed, err := strconv.ParseBool(cookieSecure)
		if err != nil {
			return Config{}, fmt.Errorf("invalid COOKIE_SECURE: %w", err)
		}
		cfg.CookieSecure = parsed
	}
	if cfg.AppEnv == "production" && !cfg.CookieSecure {
		return Config{}, fmt.Errorf("COOKIE_SECURE must be true in production")
	}

	// A working day used to expire the cookie mid-task. The shop is one office
	// on one network, so a month-long session is the useful default; set
	// SESSION_TTL to shorten it.
	ttl := getenv("SESSION_TTL", "720h")
	parsedTTL, err := time.ParseDuration(ttl)
	if err != nil {
		return Config{}, fmt.Errorf("invalid SESSION_TTL: %w", err)
	}
	if parsedTTL <= 0 {
		return Config{}, fmt.Errorf("SESSION_TTL must be positive")
	}
	cfg.SessionTTL = parsedTTL

	return cfg, nil
}

func getenv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
