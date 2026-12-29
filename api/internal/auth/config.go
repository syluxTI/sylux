package auth

import (
	"net/http"
	"strings"
	"time"
)

const (
	SessionCookieName    = "sylux_session"
	SessionCookiePath    = "/"
	EnvProduction        = "production"
	DefaultSessionTTL    = 12 * time.Hour
	DefaultLoginAttempts = 5
	DefaultLoginWindow   = 15 * time.Minute
)

const (
	WildcardPermission                       = "*"
	AuthorizationIsDecidedByThisBackendOnly  = true
	FrontendOnlyReflectsBackendAuthorization = true
	AdminSessionLabel                        = "Administrador"
)

func PermissionsGrantedByBackend() []string {
	return []string{WildcardPermission}
}

type Config struct {
	Env               string
	AdminPasswordHash string
	SessionSecret     string
	SessionTTL        time.Duration
	CookieName        string
	CookiePath        string
	CookieDomain      string
	CookieSameSite    http.SameSite
	CookieSecure      bool
	CookieHTTPOnly    bool
	AllowedOrigins    []string
	TLSEnforced       *bool
	LoginMaxAttempts  int
	LoginWindow       time.Duration
}

func (c Config) Normalized() Config {
	out := c
	out.Env = strings.ToLower(strings.TrimSpace(out.Env))
	if out.CookieName == "" {
		out.CookieName = SessionCookieName
	}
	if out.CookiePath == "" {
		out.CookiePath = SessionCookiePath
	}
	if out.CookieSameSite == 0 {
		out.CookieSameSite = http.SameSiteLaxMode
	}
	if out.SessionTTL <= 0 {
		out.SessionTTL = DefaultSessionTTL
	}
	if out.LoginMaxAttempts <= 0 {
		out.LoginMaxAttempts = DefaultLoginAttempts
	}
	if out.LoginWindow <= 0 {
		out.LoginWindow = DefaultLoginWindow
	}
	out.CookieHTTPOnly = true
	if out.Env == EnvProduction {
		out.CookieSecure = true
	}
	origins := make([]string, 0, len(out.AllowedOrigins))
	for _, origin := range out.AllowedOrigins {
		trimmed := strings.TrimRight(strings.TrimSpace(origin), "/")
		if trimmed == "" {
			continue
		}
		origins = append(origins, trimmed)
	}
	out.AllowedOrigins = origins
	return out
}

func (c Config) IsProduction() bool {
	return strings.EqualFold(strings.TrimSpace(c.Env), EnvProduction)
}

func (c Config) SameSiteLabel() string {
	switch c.CookieSameSite {
	case http.SameSiteStrictMode:
		return "strict"
	case http.SameSiteLaxMode:
		return "lax"
	case http.SameSiteNoneMode:
		return "none"
	default:
		return ""
	}
}

func (c Config) PasswordHashAlgorithm() string {
	return AlgorithmOf(c.AdminPasswordHash)
}
