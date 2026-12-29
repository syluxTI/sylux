package main

import (
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/audit"
	"github.com/syluxTI/sylux-api/internal/auth"
	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/config"
	"github.com/syluxTI/sylux-api/internal/dashboard"
	"github.com/syluxTI/sylux-api/internal/db"
	"github.com/syluxTI/sylux-api/internal/integrations"
	"github.com/syluxTI/sylux-api/internal/middleware"
	"github.com/syluxTI/sylux-api/internal/products"
	"github.com/syluxTI/sylux-api/internal/security"
	"github.com/syluxTI/sylux-api/internal/settings"
)

type platform struct {
	modules     []Module
	csrf        gin.HandlerFunc
	auditWorker *audit.Worker
}

func sameSiteFromEnv(cfg *config.Config) http.SameSite {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("SYLUX_COOKIE_SAMESITE"))) {
	case "strict":
		return http.SameSiteStrictMode
	case "lax":
		return http.SameSiteLaxMode
	case "none":
		return http.SameSiteNoneMode
	}
	if cfg.IsProduction() {
		return http.SameSiteNoneMode
	}
	return http.SameSiteLaxMode
}

func actorResolver(c *gin.Context) string {
	if session, ok := auth.SessionFrom(c); ok {
		return session.ID.String()
	}
	return "admin"
}

func buildPlatform(cfg *config.Config, pool *db.Pool, store cache.Cache, limiter *middleware.RateLimiter) (*platform, error) {
	if pool == nil {
		return &platform{}, nil
	}

	authConfig := auth.FromConfig(cfg)
	authConfig.CookieSameSite = sameSiteFromEnv(cfg)
	if authConfig.CookieSameSite == http.SameSiteNoneMode {
		authConfig.CookieSecure = true
	}

	authn := auth.New(authConfig.Normalized(), pool, store)
	session := authn.RequireSession()

	var publisher audit.Publisher
	if broadcaster, ok := cache.AsBroadcaster(store); ok {
		publisher = broadcaster
	}

	auditModule := audit.New(pool, publisher, session)
	recorder := auditModule.Recorder()

	cipher, err := integrations.NewCipherFromEnv(cfg.SessionSecret)
	if err != nil {
		return nil, err
	}

	client := &http.Client{Timeout: 10 * time.Second}

	integrationsModule := integrations.New(pool, store, cipher, recorder, client, session, actorResolver)
	settingsModule := settings.New(pool, store, recorder, session, actorResolver)
	productsModule := products.New(integrationsModule.Service(), session)
	dashboardModule := dashboard.New(pool, store, session)
	securityModule := security.New(authn, pool, limiter)

	return &platform{
		modules: []Module{
			authn,
			securityModule,
			auditModule,
			settingsModule,
			integrationsModule,
			productsModule,
			dashboardModule,
		},
		csrf:        authn.CSRF().Middleware(),
		auditWorker: auditModule.Worker(),
	}, nil
}
