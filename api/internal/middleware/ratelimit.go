package middleware

import (
	"math"
	"net/http"
	"sort"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

const unmatchedRoute = "unmatched"

type RouteLimit struct {
	Limit  int
	Window time.Duration
}

type RateLimitSnapshot struct {
	Route         string     `json:"route"`
	WindowSeconds int        `json:"windowSeconds"`
	Limit         int        `json:"limit"`
	Used          *int       `json:"used"`
	Blocked       *int       `json:"blocked"`
	ResetsAt      *time.Time `json:"resetsAt"`
}

type RateLimitOptions struct {
	Limit   int
	Window  time.Duration
	Routes  map[string]RouteLimit
	KeyFunc func(c *gin.Context) string
}

type rateVisitor struct {
	limiter     *rate.Limiter
	used        int
	windowStart time.Time
	seenAt      time.Time
}

type rateWindow struct {
	limit    RouteLimit
	start    time.Time
	peakUsed int
	blocked  int
	measured bool
}

type RateLimiter struct {
	mu        sync.Mutex
	fallback  RouteLimit
	routes    map[string]RouteLimit
	visitors  map[string]*rateVisitor
	windows   map[string]*rateWindow
	keyFunc   func(c *gin.Context) string
	lastSweep time.Time
}

func NewRateLimiter(opts RateLimitOptions) *RateLimiter {
	fallback := RouteLimit{Limit: opts.Limit, Window: opts.Window}
	if fallback.Limit <= 0 {
		fallback.Limit = 120
	}
	if fallback.Window <= 0 {
		fallback.Window = time.Minute
	}

	routes := make(map[string]RouteLimit, len(opts.Routes))
	windows := make(map[string]*rateWindow, len(opts.Routes))
	for route, limit := range opts.Routes {
		if limit.Limit <= 0 {
			limit.Limit = fallback.Limit
		}
		if limit.Window <= 0 {
			limit.Window = fallback.Window
		}
		routes[route] = limit
		windows[route] = &rateWindow{limit: limit}
	}

	keyFunc := opts.KeyFunc
	if keyFunc == nil {
		keyFunc = func(c *gin.Context) string { return c.ClientIP() }
	}

	return &RateLimiter{
		fallback:  fallback,
		routes:    routes,
		visitors:  make(map[string]*rateVisitor),
		windows:   windows,
		keyFunc:   keyFunc,
		lastSweep: time.Now(),
	}
}

func RateLimit(opts RateLimitOptions) gin.HandlerFunc {
	return NewRateLimiter(opts).Handler()
}

func (l *RateLimiter) Handler() gin.HandlerFunc {
	return func(c *gin.Context) {
		route := routeName(c)
		allowed, retryAfter := l.allow(route, routeKey(c.Request.Method, route), l.keyFunc(c))
		if allowed {
			c.Next()
			return
		}

		seconds := int(math.Ceil(retryAfter.Seconds()))
		if seconds < 1 {
			seconds = 1
		}
		c.Header("Retry-After", strconv.Itoa(seconds))
		httpx.Fail(c, httpx.NewError(
			http.StatusTooManyRequests,
			httpx.CodeRateLimited,
			"Muitas requisições para esta rota. Tente novamente em instantes.",
		))
	}
}

func (l *RateLimiter) allow(route, methodRoute, client string) (bool, time.Duration) {
	now := time.Now()

	l.mu.Lock()
	defer l.mu.Unlock()

	limit := l.limitFor(route, methodRoute)
	window := l.windows[route]
	if window == nil {
		window = &rateWindow{limit: limit, start: now}
		l.windows[route] = window
	}
	window.limit = limit
	if window.start.IsZero() || now.Sub(window.start) >= limit.Window {
		window.start = now
		window.peakUsed = 0
		window.blocked = 0
	}
	window.measured = true

	key := route + "\x00" + client
	visitor := l.visitors[key]
	if visitor == nil {
		visitor = &rateVisitor{
			limiter:     rate.NewLimiter(rate.Limit(float64(limit.Limit)/limit.Window.Seconds()), limit.Limit),
			windowStart: now,
		}
		l.visitors[key] = visitor
	}
	if now.Sub(visitor.windowStart) >= limit.Window {
		visitor.windowStart = now
		visitor.used = 0
	}
	visitor.seenAt = now

	l.sweep(now)

	if visitor.limiter.AllowN(now, 1) {
		visitor.used++
		if visitor.used > window.peakUsed {
			window.peakUsed = visitor.used
		}
		return true, 0
	}

	window.blocked++
	reservation := visitor.limiter.ReserveN(now, 1)
	delay := reservation.DelayFrom(now)
	reservation.CancelAt(now)
	if delay < 0 {
		delay = time.Second
	}
	return false, delay
}

func (l *RateLimiter) limitFor(route, methodRoute string) RouteLimit {
	if limit, ok := l.routes[methodRoute]; ok {
		return limit
	}
	if limit, ok := l.routes[route]; ok {
		return limit
	}
	return l.fallback
}

func (l *RateLimiter) sweep(now time.Time) {
	if now.Sub(l.lastSweep) < 4*l.fallback.Window {
		return
	}
	l.lastSweep = now
	for key, visitor := range l.visitors {
		if now.Sub(visitor.seenAt) > 4*l.fallback.Window {
			delete(l.visitors, key)
		}
	}
	for route, window := range l.windows {
		if _, configured := l.routes[route]; configured {
			continue
		}
		if now.Sub(window.start) > 4*window.limit.Window {
			delete(l.windows, route)
		}
	}
}

func (l *RateLimiter) Snapshot() []RateLimitSnapshot {
	now := time.Now()

	l.mu.Lock()
	defer l.mu.Unlock()

	out := make([]RateLimitSnapshot, 0, len(l.windows))
	for route, window := range l.windows {
		entry := RateLimitSnapshot{
			Route:         route,
			WindowSeconds: int(window.limit.Window.Seconds()),
			Limit:         window.limit.Limit,
		}
		if window.measured && !window.start.IsZero() && now.Sub(window.start) < window.limit.Window {
			used := window.peakUsed
			blocked := window.blocked
			resetsAt := window.start.Add(window.limit.Window).UTC()
			entry.Used = &used
			entry.Blocked = &blocked
			entry.ResetsAt = &resetsAt
		}
		out = append(out, entry)
	}

	sort.Slice(out, func(i, j int) bool { return out[i].Route < out[j].Route })
	return out
}

func routeName(c *gin.Context) string {
	if path := c.FullPath(); path != "" {
		return path
	}
	return unmatchedRoute
}

func routeKey(method, route string) string {
	return method + " " + route
}
