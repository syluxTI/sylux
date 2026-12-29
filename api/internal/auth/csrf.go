package auth

import (
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

var stateChangingMethods = map[string]struct{}{
	http.MethodPost:   {},
	http.MethodPut:    {},
	http.MethodPatch:  {},
	http.MethodDelete: {},
}

type CSRFGuard struct {
	allowed map[string]struct{}
	active  atomic.Bool
}

func NewCSRFGuard(origins []string) *CSRFGuard {
	allowed := make(map[string]struct{}, len(origins))
	for _, origin := range origins {
		normalized := normalizeOrigin(origin)
		if normalized == "" {
			continue
		}
		allowed[normalized] = struct{}{}
	}
	return &CSRFGuard{allowed: allowed}
}

func (g *CSRFGuard) Active() bool {
	return g.active.Load()
}

func (g *CSRFGuard) AllowedOrigins() []string {
	origins := make([]string, 0, len(g.allowed))
	for origin := range g.allowed {
		origins = append(origins, origin)
	}
	return origins
}

func (g *CSRFGuard) Middleware() gin.HandlerFunc {
	g.active.Store(true)
	return func(c *gin.Context) {
		if _, changes := stateChangingMethods[c.Request.Method]; !changes {
			c.Next()
			return
		}
		if g.permits(c) {
			c.Next()
			return
		}
		httpx.Fail(c, httpx.Forbidden("Origem da requisição não autorizada para operações que alteram estado."))
	}
}

func (g *CSRFGuard) permits(c *gin.Context) bool {
	origin := normalizeOrigin(c.GetHeader("Origin"))
	if origin == "" {
		origin = normalizeOrigin(c.GetHeader("Referer"))
	}
	if origin == "" {
		return false
	}
	if _, ok := g.allowed[origin]; ok {
		return true
	}
	return origin == normalizeOrigin(requestOrigin(c))
}

func requestOrigin(c *gin.Context) string {
	scheme := "http"
	if c.Request.TLS != nil {
		scheme = "https"
	}
	if forwarded := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto")); forwarded != "" {
		scheme = strings.ToLower(strings.Split(forwarded, ",")[0])
	}
	host := c.Request.Host
	if host == "" {
		return ""
	}
	return scheme + "://" + host
}

func normalizeOrigin(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "null" {
		return ""
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return ""
	}
	return strings.ToLower(parsed.Scheme) + "://" + strings.ToLower(parsed.Host)
}
