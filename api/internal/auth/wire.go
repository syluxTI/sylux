package auth

import (
	"net/http"
	"strings"

	"github.com/syluxTI/sylux-api/internal/config"
)

func FromConfig(cfg *config.Config) Config {
	if cfg == nil {
		return Config{}.Normalized()
	}
	secure := cfg.CookieSecure()
	origins := cfg.CORSOrigins()
	return Config{
		Env:               string(cfg.Env),
		AdminPasswordHash: cfg.AdminPasswordHash,
		SessionSecret:     cfg.SessionSecret,
		SessionTTL:        cfg.SessionTTL,
		CookieName:        cfg.CookieName,
		CookiePath:        SessionCookiePath,
		CookieDomain:      cfg.CookieDomain,
		CookieSameSite:    http.SameSiteLaxMode,
		CookieSecure:      secure,
		CookieHTTPOnly:    true,
		AllowedOrigins:    origins,
		TLSEnforced:       deriveTLSEnforced(secure, origins),
		LoginMaxAttempts:  DefaultLoginAttempts,
		LoginWindow:       DefaultLoginWindow,
	}.Normalized()
}

func deriveTLSEnforced(cookieSecure bool, origins []string) *bool {
	if len(origins) == 0 {
		return nil
	}
	if !cookieSecure {
		value := false
		return &value
	}
	for _, origin := range origins {
		if !strings.HasPrefix(strings.ToLower(strings.TrimSpace(origin)), "https://") {
			value := false
			return &value
		}
	}
	value := true
	return &value
}
