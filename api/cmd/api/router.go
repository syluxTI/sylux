package main

import (
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/config"
	"github.com/syluxTI/sylux-api/internal/httpx"
	"github.com/syluxTI/sylux-api/internal/middleware"
)

type Module interface {
	Register(r *gin.RouterGroup)
}

func registerModules(v1 *gin.RouterGroup, modules ...Module) {
	for _, module := range modules {
		if module == nil {
			continue
		}
		module.Register(v1)
	}
}

type routerDeps struct {
	cfg     *config.Config
	logger  *slog.Logger
	health  *healthHandler
	limiter *middleware.RateLimiter
	csrf    gin.HandlerFunc
	modules []Module
}

func newRouter(deps routerDeps) *gin.Engine {
	router := gin.New()
	router.RedirectTrailingSlash = false
	router.HandleMethodNotAllowed = true

	if len(deps.cfg.TrustedProxies) > 0 {
		if err := router.SetTrustedProxies(deps.cfg.TrustedProxies); err != nil {
			deps.logger.Warn("trusted_proxies_invalid", slog.String("error", err.Error()))
		}
	}

	router.Use(middleware.Correlation())
	router.Use(middleware.Recovery(deps.logger))
	router.Use(middleware.Logging(deps.logger, "/healthz", "/readyz", "/v1/healthz", "/v1/readyz"))
	router.Use(middleware.CORS(deps.cfg.CORSOrigins()))

	router.NoRoute(func(c *gin.Context) {
		httpx.Fail(c, httpx.NotFound("Recurso não encontrado."))
	})
	router.NoMethod(func(c *gin.Context) {
		httpx.Fail(c, httpx.NotFound("Método não suportado para este recurso."))
	})

	router.GET("/healthz", deps.health.liveness)
	router.GET("/readyz", deps.health.readiness)
	router.GET("/v1/healthz", deps.health.liveness)
	router.GET("/v1/readyz", deps.health.readiness)

	v1 := router.Group("/v1")
	v1.Use(deps.limiter.Handler())
	v1.Use(middleware.Timeout(deps.cfg.RequestTimeout))
	if deps.csrf != nil {
		v1.Use(deps.csrf)
	}

	registerModules(v1, deps.modules...)

	return router
}

func rateLimitOptions(cfg *config.Config) middleware.RateLimitOptions {
	return middleware.RateLimitOptions{
		Limit:  cfg.RateLimitRequests,
		Window: cfg.RateLimitWindow,
		Routes: map[string]middleware.RouteLimit{
			"POST /v1/auth/login": {Limit: 10, Window: time.Minute},
		},
	}
}
