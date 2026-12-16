package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lol-hi/luckybenkyou/backend/internal/api"
	"github.com/lol-hi/luckybenkyou/backend/internal/config"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.New(slog.NewJSONHandler(os.Stderr, nil)).Error("failed to load config", "error", err)
		os.Exit(1)
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: cfg.LogLevel,
	}))

	rootCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(rootCtx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("failed to create database pool", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	loader := content.NewPostgresLoader(pool, cfg.DBRole)
	mgr := content.NewManager(loader, logger)

	initCtx, cancelInit := context.WithTimeout(rootCtx, 10*time.Second)
	if _, err := mgr.ReloadIfChanged(initCtx); err != nil {
		logger.Warn("initial content snapshot load failed; will retry in background", "error", err)
	}
	cancelInit()

	pollDone := mgr.StartPolling(rootCtx, cfg.ReloadInterval)

	srv := api.NewServer(mgr, cfg.MaxDepth, logger)
	router := api.NewRouter(srv, api.Options{
		AllowedOrigins: cfg.CORSAllowedOrigins,
		Logger:         logger,
	})

	httpServer := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("starting HTTP server", "addr", httpServer.Addr, "max_depth", cfg.MaxDepth)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		if err != nil {
			logger.Error("http server error", "error", err)
			stop()
			<-pollDone
			os.Exit(1)
		}
	case <-rootCtx.Done():
		logger.Info("shutdown signal received")
	}

	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShutdown()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", "error", err)
	}
	<-pollDone
	logger.Info("server stopped")
}
