package main

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/db"
)

const (
	statusOK       = "ok"
	statusDegraded = "degraded"
	statusDown     = "down"

	componentDatabase = "database"
	componentCache    = "cache"
	componentWorker   = "worker"
)

type componentCheck struct {
	Status    string  `json:"status"`
	LatencyMs *int64  `json:"latencyMs"`
	Detail    *string `json:"detail"`
	Version   *string `json:"version"`
}

type livenessBody struct {
	Status        string `json:"status"`
	Version       string `json:"version"`
	UptimeSeconds int64  `json:"uptimeSeconds"`
}

type readinessBody struct {
	Status        string                    `json:"status"`
	Version       string                    `json:"version"`
	UptimeSeconds int64                     `json:"uptimeSeconds"`
	CheckedAt     string                    `json:"checkedAt"`
	Checks        map[string]componentCheck `json:"checks"`
	Unconfigured  []string                  `json:"unconfigured"`
}

type componentProbe func(ctx context.Context) error

type watchedComponent struct {
	name     string
	required bool
	probe    componentProbe
}

type healthHandler struct {
	version   string
	startedAt time.Time
	pool      *db.Pool
	cache     cache.Cache
	timeout   time.Duration
	watched   []watchedComponent
}

func newHealthHandler(version string, pool *db.Pool, store cache.Cache, timeout time.Duration) *healthHandler {
	if timeout <= 0 {
		timeout = 2 * time.Second
	}
	return &healthHandler{
		version:   version,
		startedAt: time.Now(),
		pool:      pool,
		cache:     store,
		timeout:   timeout,
	}
}

func (h *healthHandler) watch(name string, required bool, probe componentProbe) {
	if name == "" || probe == nil {
		return
	}
	h.watched = append(h.watched, watchedComponent{name: name, required: required, probe: probe})
}

func (h *healthHandler) uptimeSeconds() int64 {
	return int64(time.Since(h.startedAt).Seconds())
}

func (h *healthHandler) liveness(c *gin.Context) {
	c.JSON(http.StatusOK, livenessBody{
		Status:        statusOK,
		Version:       h.version,
		UptimeSeconds: h.uptimeSeconds(),
	})
}

func (h *healthHandler) readiness(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), h.timeout)
	defer cancel()

	checks := make(map[string]componentCheck, 3)
	ready := true
	degraded := false

	if h.pool != nil {
		started := time.Now()
		err := h.pool.Ping(ctx)
		latency := time.Since(started).Milliseconds()
		if err != nil {
			ready = false
			checks[componentDatabase] = componentCheck{
				Status:    statusDown,
				LatencyMs: &latency,
				Detail:    text(err.Error()),
			}
		} else {
			serverVersion, versionErr := h.pool.ServerVersion(ctx)
			check := componentCheck{Status: statusOK, LatencyMs: &latency}
			if versionErr == nil && serverVersion != "" {
				check.Version = text(serverVersion)
			}
			checks[componentDatabase] = check
		}
	} else {
		ready = false
	}

	if h.cache != nil && h.cache.Enabled() {
		started := time.Now()
		err := h.cache.Ping(ctx)
		latency := time.Since(started).Milliseconds()
		if err != nil {
			degraded = true
			checks[componentCache] = componentCheck{
				Status:    statusDown,
				LatencyMs: &latency,
				Detail:    text(err.Error()),
			}
		} else {
			checks[componentCache] = componentCheck{Status: statusOK, LatencyMs: &latency}
		}
	}

	for _, component := range h.watched {
		started := time.Now()
		err := component.probe(ctx)
		latency := time.Since(started).Milliseconds()
		if err != nil {
			if component.required {
				ready = false
			} else {
				degraded = true
			}
			checks[component.name] = componentCheck{
				Status:    statusDown,
				LatencyMs: &latency,
				Detail:    text(err.Error()),
			}
			continue
		}
		checks[component.name] = componentCheck{Status: statusOK, LatencyMs: &latency}
	}

	unconfigured := make([]string, 0, 3)
	for _, name := range []string{componentDatabase, componentCache, componentWorker} {
		if _, ok := checks[name]; !ok {
			unconfigured = append(unconfigured, name)
		}
	}

	status := statusOK
	switch {
	case !ready:
		status = statusDown
	case degraded:
		status = statusDegraded
	}

	httpStatus := http.StatusOK
	if !ready {
		httpStatus = http.StatusServiceUnavailable
	}

	c.JSON(httpStatus, readinessBody{
		Status:        status,
		Version:       h.version,
		UptimeSeconds: h.uptimeSeconds(),
		CheckedAt:     time.Now().UTC().Format(time.RFC3339),
		Checks:        checks,
		Unconfigured:  unconfigured,
	})
}

func text(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}
