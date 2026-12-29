package auth

import (
	"context"
	"net"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

type Querier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type Cache interface {
	Get(ctx context.Context, key string, dest any) (bool, error)
	Set(ctx context.Context, key string, value any, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
	Enabled() bool
}

const maxUserAgentLength = 512

type RequestMeta struct {
	IP            string
	UserAgent     string
	CorrelationID *uuid.UUID
}

func MetaFrom(c *gin.Context) RequestMeta {
	meta := RequestMeta{
		IP:        normalizeIP(c.ClientIP()),
		UserAgent: truncate(strings.TrimSpace(c.Request.UserAgent()), maxUserAgentLength),
	}
	if parsed, err := uuid.Parse(httpx.CorrelationID(c)); err == nil {
		meta.CorrelationID = &parsed
	}
	return meta
}

func (m RequestMeta) IPPointer() *string {
	if m.IP == "" {
		return nil
	}
	value := m.IP
	return &value
}

func (m RequestMeta) UserAgentPointer() *string {
	if m.UserAgent == "" {
		return nil
	}
	value := m.UserAgent
	return &value
}

func normalizeIP(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if host, _, err := net.SplitHostPort(trimmed); err == nil {
		trimmed = host
	}
	if net.ParseIP(trimmed) == nil {
		return ""
	}
	return trimmed
}

func truncate(value string, limit int) string {
	if len(value) <= limit {
		return value
	}
	return value[:limit]
}
