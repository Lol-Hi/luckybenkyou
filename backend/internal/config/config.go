// Package config loads and validates runtime configuration from environment variables.
package config

import (
	"fmt"
	"log/slog"
	"math"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	defaultPort               = "8080"
	defaultReloadInterval     = 30 * time.Second
	defaultMaxDepth           = 1
	defaultMaxNestedSlots     = 1
	defaultCORSAllowedOrigins = "http://localhost:5173"
	defaultLogLevel           = "info"
)

// Config holds runtime configuration loaded from environment variables with sensible local defaults.
type Config struct {
	Port               string
	DatabaseURL        string
	DBRole             string
	DBMaxConns         int32
	ReloadInterval     time.Duration
	MaxDepth           int
	MaxNestedSlots     int
	CORSAllowedOrigins []string
	LogLevel           slog.Level
}

// Load reads Config from process environment variables.
func Load() (Config, error) {
	return LoadFrom(os.LookupEnv)
}

// LoadFrom reads [Config] using lookup, validating BACKEND_DB_URL, numeric bounds, durations, and log levels.
func LoadFrom(lookup func(string) (string, bool)) (Config, error) {
	dbURL, ok := lookup("BACKEND_DB_URL")
	if !ok || strings.TrimSpace(dbURL) == "" {
		return Config{}, fmt.Errorf("BACKEND_DB_URL is required")
	}

	port := defaultPort
	if v, ok := lookup("PORT"); ok && strings.TrimSpace(v) != "" {
		n, err := strconv.Atoi(strings.TrimSpace(v))
		if err != nil || n <= 0 || n > 65535 {
			return Config{}, fmt.Errorf("invalid PORT %q", v)
		}
		port = strconv.Itoa(n)
	}

	dbRole := ""
	if v, ok := lookup("DB_ROLE"); ok {
		dbRole = strings.TrimSpace(v)
	}

	var dbMaxConns int32
	if v, ok := lookup("DB_MAX_CONNS"); ok && strings.TrimSpace(v) != "" {
		n, err := strconv.Atoi(strings.TrimSpace(v))
		if err != nil || n < 0 || n > math.MaxInt32 {
			return Config{}, fmt.Errorf("invalid DB_MAX_CONNS %q", v)
		}
		dbMaxConns = int32(n)
	}

	reloadInterval := defaultReloadInterval
	if v, ok := lookup("RELOAD_INTERVAL"); ok && strings.TrimSpace(v) != "" {
		d, err := time.ParseDuration(strings.TrimSpace(v))
		if err != nil || d <= 0 {
			return Config{}, fmt.Errorf("invalid RELOAD_INTERVAL %q", v)
		}
		reloadInterval = d
	}

	maxDepth, err := parseNonNegativeInt(lookup, "MAX_DEPTH", defaultMaxDepth)
	if err != nil {
		return Config{}, err
	}

	maxNestedSlots, err := parseNonNegativeInt(lookup, "MAX_NESTED_SLOTS", defaultMaxNestedSlots)
	if err != nil {
		return Config{}, err
	}

	originsRaw := defaultCORSAllowedOrigins
	if v, ok := lookup("CORS_ALLOWED_ORIGINS"); ok && strings.TrimSpace(v) != "" {
		originsRaw = v
	}
	origins := parseOrigins(originsRaw)

	levelRaw := defaultLogLevel
	if v, ok := lookup("LOG_LEVEL"); ok && strings.TrimSpace(v) != "" {
		levelRaw = strings.TrimSpace(v)
	}
	logLevel, err := parseLogLevel(levelRaw)
	if err != nil {
		return Config{}, err
	}

	return Config{
		Port:               port,
		DatabaseURL:        strings.TrimSpace(dbURL),
		DBRole:             dbRole,
		DBMaxConns:         dbMaxConns,
		ReloadInterval:     reloadInterval,
		MaxDepth:           maxDepth,
		MaxNestedSlots:     maxNestedSlots,
		CORSAllowedOrigins: origins,
		LogLevel:           logLevel,
	}, nil
}

// parseNonNegativeInt reads an optional integer env var, returning fallback when unset or blank.
func parseNonNegativeInt(lookup func(string) (string, bool), key string, fallback int) (int, error) {
	v, ok := lookup(key)
	if !ok || strings.TrimSpace(v) == "" {
		return fallback, nil
	}
	n, err := strconv.Atoi(strings.TrimSpace(v))
	if err != nil || n < 0 {
		return 0, fmt.Errorf("invalid %s %q", key, v)
	}
	return n, nil
}

// parseOrigins splits a comma-separated CORS origin list into trimmed, non-empty patterns.
func parseOrigins(raw string) []string {
	parts := strings.Split(raw, ",")
	origins := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	return origins
}

// parseLogLevel maps case-insensitive log level names ("debug", "info", "warn"/"warning", "error") to slog levels.
func parseLogLevel(raw string) (slog.Level, error) {
	switch strings.ToLower(raw) {
	case "debug":
		return slog.LevelDebug, nil
	case "info":
		return slog.LevelInfo, nil
	case "warn", "warning":
		return slog.LevelWarn, nil
	case "error":
		return slog.LevelError, nil
	default:
		return slog.LevelInfo, fmt.Errorf("invalid LOG_LEVEL %q", raw)
	}
}
