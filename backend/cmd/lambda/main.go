// Command lambda runs the LuckyBenkyou API as an AWS Lambda HTTP adapter with lazy snapshot reloads.
package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/awslabs/aws-lambda-go-api-proxy/httpadapter"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lol-hi/luckybenkyou/backend/internal/api"
	"github.com/lol-hi/luckybenkyou/backend/internal/config"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

const (
	defaultLambdaDBMaxConns int32 = 2
	snapshotInitTimeout           = 10 * time.Second
	snapshotRefreshTimeout        = 5 * time.Second
)

// newPoolConfig builds a pgxpool configuration bounded to defaultLambdaDBMaxConns when DBMaxConns is unset.
func newPoolConfig(cfg config.Config) (*pgxpool.Config, error) {
	poolCfg, err := pgxpool.ParseConfig(cfg.DatabaseURL)
	if err != nil {
		return nil, err
	}
	maxConns := cfg.DBMaxConns
	if maxConns == 0 {
		maxConns = defaultLambdaDBMaxConns
	}
	poolCfg.MaxConns = maxConns
	poolCfg.MaxConnIdleTime = 1 * time.Minute
	return poolCfg, nil
}

// withLazyReload refreshes the content snapshot at most once per interval before delegating to next.
// Reload errors are logged as warnings so requests continue serving against the last loaded snapshot.
func withLazyReload(mgr *content.Manager, interval time.Duration, logger *slog.Logger, next http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		refreshCtx, cancel := context.WithTimeout(r.Context(), snapshotRefreshTimeout)
		_, err := mgr.ReloadIfStale(refreshCtx, interval)
		cancel()
		if err != nil {
			logger.WarnContext(r.Context(), "content snapshot refresh failed", "error", err)
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.New(slog.NewJSONHandler(os.Stderr, nil)).Error("failed to load config", "error", err)
		os.Exit(1)
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: cfg.LogLevel,
	}))

	poolCfg, err := newPoolConfig(cfg)
	if err != nil {
		logger.Error("failed to parse database config", "error", err)
		os.Exit(1)
	}

	pool, err := pgxpool.NewWithConfig(context.Background(), poolCfg)
	if err != nil {
		logger.Error("failed to create database pool", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	loader := content.NewPostgresLoader(pool, cfg.DBRole)
	mgr := content.NewManager(loader, logger)

	initCtx, cancelInit := context.WithTimeout(context.Background(), snapshotInitTimeout)
	if _, err := mgr.ReloadIfChanged(initCtx); err != nil {
		logger.Warn("initial content snapshot load failed; will retry on request", "error", err)
	}
	cancelInit()

	nestingPolicy := generator.NestingPolicy{
		Default: generator.NestingLimits{
			MaxDepth:       cfg.MaxDepth,
			MaxNestedSlots: cfg.MaxNestedSlots,
		},
	}
	srv := api.NewServer(mgr, nestingPolicy, logger)
	router := api.NewRouter(srv, api.Options{
		AllowedOrigins: cfg.CORSAllowedOrigins,
		Logger:         logger,
	})
	handler := withLazyReload(mgr, cfg.ReloadInterval, logger, router)

	lambda.Start(httpadapter.NewV2(handler).ProxyWithContext)
}
