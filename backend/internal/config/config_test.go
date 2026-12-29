package config

import (
	"log/slog"
	"testing"
	"time"
)

func TestLoadFromLookupDefaults(t *testing.T) {
	env := map[string]string{
		"BACKEND_DB_URL": "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
	}
	cfg, err := LoadFrom(func(k string) (string, bool) {
		v, ok := env[k]
		return v, ok
	})
	if err != nil {
		t.Fatalf("LoadFrom returned unexpected error: %v", err)
	}
	if cfg.Port != "8080" {
		t.Errorf("Port = %q, want %q", cfg.Port, "8080")
	}
	if cfg.DatabaseURL != env["BACKEND_DB_URL"] {
		t.Errorf("DatabaseURL = %q, want %q", cfg.DatabaseURL, env["BACKEND_DB_URL"])
	}
	if cfg.DBRole != "" {
		t.Errorf("DBRole = %q, want empty", cfg.DBRole)
	}
	if cfg.DBMaxConns != 0 {
		t.Errorf("DBMaxConns = %d, want 0", cfg.DBMaxConns)
	}
	if cfg.ReloadInterval != 30*time.Second {
		t.Errorf("ReloadInterval = %v, want 30s", cfg.ReloadInterval)
	}
	if cfg.MaxDepth != 1 {
		t.Errorf("MaxDepth = %d, want 1", cfg.MaxDepth)
	}
	if cfg.MaxNestedSlots != 1 {
		t.Errorf("MaxNestedSlots = %d, want 1", cfg.MaxNestedSlots)
	}
	if len(cfg.CORSAllowedOrigins) != 1 || cfg.CORSAllowedOrigins[0] != "http://localhost:5173" {
		t.Errorf("CORSAllowedOrigins = %v, want [http://localhost:5173]", cfg.CORSAllowedOrigins)
	}
	if cfg.LogLevel != slog.LevelInfo {
		t.Errorf("LogLevel = %v, want INFO", cfg.LogLevel)
	}
}

func TestLoadFromOverrides(t *testing.T) {
	env := map[string]string{
		"PORT":                 "9090",
		"BACKEND_DB_URL":       "postgresql://user:pass@db:5432/app",
		"DB_ROLE":              "backend_reader",
		"DB_MAX_CONNS":         "2",
		"RELOAD_INTERVAL":      "45s",
		"MAX_DEPTH":            "3",
		"MAX_NESTED_SLOTS":     "2",
		"CORS_ALLOWED_ORIGINS": "http://localhost:5173, https://app.example.com",
		"LOG_LEVEL":            "debug",
	}
	cfg, err := LoadFrom(func(k string) (string, bool) {
		v, ok := env[k]
		return v, ok
	})
	if err != nil {
		t.Fatalf("LoadFrom returned unexpected error: %v", err)
	}
	if cfg.Port != "9090" {
		t.Errorf("Port = %q, want 9090", cfg.Port)
	}
	if cfg.DBRole != "backend_reader" {
		t.Errorf("DBRole = %q, want backend_reader", cfg.DBRole)
	}
	if cfg.DBMaxConns != 2 {
		t.Errorf("DBMaxConns = %d, want 2", cfg.DBMaxConns)
	}
	if cfg.ReloadInterval != 45*time.Second {
		t.Errorf("ReloadInterval = %v, want 45s", cfg.ReloadInterval)
	}
	if cfg.MaxDepth != 3 {
		t.Errorf("MaxDepth = %d, want 3", cfg.MaxDepth)
	}
	if cfg.MaxNestedSlots != 2 {
		t.Errorf("MaxNestedSlots = %d, want 2", cfg.MaxNestedSlots)
	}
	if len(cfg.CORSAllowedOrigins) != 2 || cfg.CORSAllowedOrigins[1] != "https://app.example.com" {
		t.Errorf("CORSAllowedOrigins = %v, want 2 origins", cfg.CORSAllowedOrigins)
	}
	if cfg.LogLevel != slog.LevelDebug {
		t.Errorf("LogLevel = %v, want DEBUG", cfg.LogLevel)
	}
}

func TestLoadFromZeroNestingBounds(t *testing.T) {
	env := map[string]string{
		"BACKEND_DB_URL":   "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
		"MAX_DEPTH":        "0",
		"MAX_NESTED_SLOTS": "0",
	}
	cfg, err := LoadFrom(func(k string) (string, bool) {
		v, ok := env[k]
		return v, ok
	})
	if err != nil {
		t.Fatalf("LoadFrom returned unexpected error: %v", err)
	}
	if cfg.MaxDepth != 0 {
		t.Errorf("MaxDepth = %d, want 0", cfg.MaxDepth)
	}
	if cfg.MaxNestedSlots != 0 {
		t.Errorf("MaxNestedSlots = %d, want 0", cfg.MaxNestedSlots)
	}
}

func TestLoadFromValidationErrors(t *testing.T) {
	cases := []struct {
		name string
		env  map[string]string
	}{
		{
			name: "missing BACKEND_DB_URL",
			env:  map[string]string{},
		},
		{
			name: "invalid PORT",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "PORT": "abc"},
		},
		{
			name: "invalid RELOAD_INTERVAL",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "RELOAD_INTERVAL": "not-a-dur"},
		},
		{
			name: "non-positive RELOAD_INTERVAL",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "RELOAD_INTERVAL": "0s"},
		},
		{
			name: "negative MAX_DEPTH",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "MAX_DEPTH": "-1"},
		},
		{
			name: "non-numeric MAX_DEPTH",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "MAX_DEPTH": "abc"},
		},
		{
			name: "negative MAX_NESTED_SLOTS",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "MAX_NESTED_SLOTS": "-1"},
		},
		{
			name: "non-numeric MAX_NESTED_SLOTS",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "MAX_NESTED_SLOTS": "abc"},
		},
		{
			name: "invalid LOG_LEVEL",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "LOG_LEVEL": "verbose"},
		},
		{
			name: "negative DB_MAX_CONNS",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "DB_MAX_CONNS": "-1"},
		},
		{
			name: "non-numeric DB_MAX_CONNS",
			env:  map[string]string{"BACKEND_DB_URL": "postgres://x", "DB_MAX_CONNS": "abc"},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := LoadFrom(func(k string) (string, bool) {
				v, ok := tc.env[k]
				return v, ok
			})
			if err == nil {
				t.Fatalf("expected error for %s, got nil", tc.name)
			}
		})
	}
}
