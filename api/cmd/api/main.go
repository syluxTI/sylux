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

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/config"
	"github.com/syluxTI/sylux-api/internal/db"
	"github.com/syluxTI/sylux-api/internal/middleware"
	"github.com/syluxTI/sylux-api/internal/migrations"
)

var version = "dev"

func main() {
	if err := run(); err != nil {
		slog.Error("startup_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.Version == "dev" && version != "" {
		cfg.Version = version
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))
	slog.SetDefault(logger)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	logger.Info("boot",
		slog.String("env", string(cfg.Env)),
		slog.String("version", cfg.Version),
		slog.String("port", cfg.Port),
		slog.Bool("databaseConfigured", cfg.DatabaseConfigured()),
		slog.Bool("cacheEnabled", cfg.CacheEnabled()),
		slog.Int("corsOrigins", len(cfg.CORSOrigins())),
	)

	var pool *db.Pool
	if cfg.DatabaseConfigured() {
		pool, err = db.OpenWith(ctx, cfg.DatabaseURL, db.Settings{
			MaxConns:          cfg.DBMaxConns,
			MinConns:          cfg.DBMinConns,
			MaxConnLifetime:   cfg.DBMaxConnLifetime,
			MaxConnIdleTime:   cfg.DBMaxConnIdleTime,
			HealthCheckPeriod: cfg.DBHealthCheckPeriod,
			ConnectTimeout:    cfg.DBConnectTimeout,
		})
		if err != nil {
			return err
		}
		defer pool.Close()

		if err := migrations.Run(ctx, pool); err != nil {
			return err
		}
		logger.Info("database_ready", slog.Int("maxConns", int(cfg.DBMaxConns)))
	} else {
		logger.Warn("database_not_configured", slog.String("variable", "DATABASE_URL"))
	}

	store, err := cache.New(cfg)
	if err != nil {
		return err
	}
	defer func() {
		if err := cache.Close(store); err != nil {
			logger.Error("cache_close_failed", slog.String("error", err.Error()))
		}
	}()

	if store.Enabled() {
		pingCtx, cancel := context.WithTimeout(ctx, cfg.ReadinessTimeout)
		if err := store.Ping(pingCtx); err != nil {
			logger.Warn("cache_unreachable", slog.String("error", err.Error()))
		} else {
			logger.Info("cache_ready", slog.String("prefix", cfg.CachePrefix))
		}
		cancel()
	} else {
		logger.Warn("cache_disabled", slog.String("variable", "REDIS_URL"))
	}

	if cfg.IsDevelopment() {
		gin.SetMode(gin.DebugMode)
	} else {
		gin.SetMode(gin.ReleaseMode)
	}

	limiter := middleware.NewRateLimiter(rateLimitOptions(cfg))
	health := newHealthHandler(cfg.Version, pool, store, cfg.ReadinessTimeout)

	plat, err := buildPlatform(cfg, pool, store, limiter)
	if err != nil {
		return err
	}
	if plat.auditWorker != nil {
		plat.auditWorker.Start(ctx)
		defer plat.auditWorker.Stop()
	}

	router := newRouter(routerDeps{
		cfg:     cfg,
		logger:  logger,
		health:  health,
		limiter: limiter,
		csrf:    plat.csrf,
		modules: plat.modules,
	})

	server := &http.Server{
		Addr:              cfg.Addr(),
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       cfg.RequestTimeout + 10*time.Second,
		WriteTimeout:      cfg.RequestTimeout + 15*time.Second,
		IdleTimeout:       90 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	serverErr := make(chan error, 1)
	go func() {
		logger.Info("http_server_listening", slog.String("addr", server.Addr))
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
			return
		}
		serverErr <- nil
	}()

	select {
	case err := <-serverErr:
		return err
	case <-ctx.Done():
		stop()
		logger.Info("shutdown_started", slog.String("timeout", cfg.ShutdownTimeout.String()))

		shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
		defer cancel()

		if err := server.Shutdown(shutdownCtx); err != nil {
			logger.Error("shutdown_forced", slog.String("error", err.Error()))
			if closeErr := server.Close(); closeErr != nil {
				logger.Error("shutdown_close_failed", slog.String("error", closeErr.Error()))
			}
		}
		logger.Info("shutdown_complete")
	}

	return nil
}
