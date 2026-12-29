package dashboard

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

const (
	DefaultPeriodHours = 24
	MinPeriodHours     = 1
	MaxPeriodHours     = 720
	DefaultCacheTTL    = 15 * time.Second
	cacheKeyPrefix     = "dashboard:overview:"
)

type DB interface {
	Begin(ctx context.Context) (pgx.Tx, error)
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type ProductCounts struct {
	Aquiles   *int64 `json:"aquiles"`
	Loopgate  *int64 `json:"loopgate"`
	Horsepass *int64 `json:"horsepass"`
}

type Overview struct {
	GeneratedAt            *string        `json:"generatedAt"`
	PeriodHours            *int           `json:"periodHours"`
	Records                *ProductCounts `json:"records"`
	AuditEvents            *int64         `json:"auditEvents"`
	ErrorRatePercent       *float64       `json:"errorRatePercent"`
	AverageLatencyMs       *float64       `json:"averageLatencyMs"`
	PendingAsyncOperations *int64         `json:"pendingAsyncOperations"`
	ConnectedIntegrations  *int64         `json:"connectedIntegrations"`
	TotalIntegrations      *int64         `json:"totalIntegrations"`
}

type Service struct {
	db    DB
	cache cache.Cache
}

func NewService(db DB, store cache.Cache) *Service {
	return &Service{db: db, cache: store}
}

func (s *Service) Overview(ctx context.Context, periodHours int) (Overview, error) {
	if cached, ok := s.fromCache(ctx, periodHours); ok {
		return cached, nil
	}

	since := time.Now().UTC().Add(-time.Duration(periodHours) * time.Hour)

	auditTotal, auditFailures, err := countAuditEvents(ctx, s.db, since)
	if err != nil {
		return Overview{}, httpx.Internal("Não foi possível contar os eventos de auditoria.", err)
	}
	pending, err := countPendingOutbox(ctx, s.db)
	if err != nil {
		return Overview{}, httpx.Internal("Não foi possível contar as operações assíncronas pendentes.", err)
	}
	connected, total, err := countIntegrations(ctx, s.db)
	if err != nil {
		return Overview{}, httpx.Internal("Não foi possível contar as integrações.", err)
	}
	latency, err := averageProbeLatency(ctx, s.db, since)
	if err != nil {
		return Overview{}, httpx.Internal("Não foi possível medir a latência das integrações.", err)
	}

	generatedAt := time.Now().UTC().Format(time.RFC3339Nano)
	period := periodHours
	out := Overview{
		GeneratedAt:            &generatedAt,
		PeriodHours:            &period,
		Records:                &ProductCounts{},
		AuditEvents:            &auditTotal,
		PendingAsyncOperations: &pending,
		ConnectedIntegrations:  &connected,
		TotalIntegrations:      &total,
		AverageLatencyMs:       latency,
	}
	if auditTotal > 0 {
		rate := (float64(auditFailures) / float64(auditTotal)) * 100
		out.ErrorRatePercent = &rate
	}

	s.toCache(ctx, periodHours, out)
	return out, nil
}

func (s *Service) cacheReady() bool {
	return s.cache != nil && s.cache.Enabled()
}

func (s *Service) fromCache(ctx context.Context, periodHours int) (Overview, bool) {
	if !s.cacheReady() {
		return Overview{}, false
	}
	var out Overview
	found, err := s.cache.Get(ctx, cacheKey(periodHours), &out)
	if err != nil || !found {
		return Overview{}, false
	}
	return out, true
}

func (s *Service) toCache(ctx context.Context, periodHours int, value Overview) {
	if !s.cacheReady() {
		return
	}
	_ = s.cache.Set(ctx, cacheKey(periodHours), value, DefaultCacheTTL)
}

func (s *Service) Invalidate(ctx context.Context, periodHours int) {
	if !s.cacheReady() {
		return
	}
	_ = s.cache.Delete(ctx, cacheKey(periodHours))
}

func cacheKey(periodHours int) string {
	return cacheKeyPrefix + strconv.Itoa(periodHours)
}
