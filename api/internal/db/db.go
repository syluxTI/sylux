package db

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Settings struct {
	MaxConns          int32
	MinConns          int32
	MaxConnLifetime   time.Duration
	MaxConnIdleTime   time.Duration
	HealthCheckPeriod time.Duration
	ConnectTimeout    time.Duration
}

func DefaultSettings() Settings {
	return Settings{
		MaxConns:          10,
		MinConns:          1,
		MaxConnLifetime:   time.Hour,
		MaxConnIdleTime:   30 * time.Minute,
		HealthCheckPeriod: time.Minute,
		ConnectTimeout:    10 * time.Second,
	}
}

type Pool struct {
	*pgxpool.Pool
}

type Stats struct {
	MaxConns             int32 `json:"maxConns"`
	TotalConns           int32 `json:"totalConns"`
	AcquiredConns        int32 `json:"acquiredConns"`
	IdleConns            int32 `json:"idleConns"`
	ConstructingConns    int32 `json:"constructingConns"`
	AcquireCount         int64 `json:"acquireCount"`
	EmptyAcquireCount    int64 `json:"emptyAcquireCount"`
	CanceledAcquireCount int64 `json:"canceledAcquireCount"`
	NewConnsCount        int64 `json:"newConnsCount"`
}

func Open(ctx context.Context, dsn string) (*Pool, error) {
	return OpenWith(ctx, dsn, DefaultSettings())
}

func OpenWith(ctx context.Context, dsn string, settings Settings) (*Pool, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, fmt.Errorf("db: DSN do PostgreSQL vazio")
	}

	poolConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("db: DSN do PostgreSQL inválido: %w", err)
	}

	defaults := DefaultSettings()
	if settings.MaxConns <= 0 {
		settings.MaxConns = defaults.MaxConns
	}
	if settings.MinConns < 0 {
		settings.MinConns = defaults.MinConns
	}
	if settings.MinConns > settings.MaxConns {
		settings.MinConns = settings.MaxConns
	}
	if settings.MaxConnLifetime <= 0 {
		settings.MaxConnLifetime = defaults.MaxConnLifetime
	}
	if settings.MaxConnIdleTime <= 0 {
		settings.MaxConnIdleTime = defaults.MaxConnIdleTime
	}
	if settings.HealthCheckPeriod <= 0 {
		settings.HealthCheckPeriod = defaults.HealthCheckPeriod
	}
	if settings.ConnectTimeout <= 0 {
		settings.ConnectTimeout = defaults.ConnectTimeout
	}

	poolConfig.MaxConns = settings.MaxConns
	poolConfig.MinConns = settings.MinConns
	poolConfig.MaxConnLifetime = settings.MaxConnLifetime
	poolConfig.MaxConnIdleTime = settings.MaxConnIdleTime
	poolConfig.HealthCheckPeriod = settings.HealthCheckPeriod
	poolConfig.ConnConfig.ConnectTimeout = settings.ConnectTimeout

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, fmt.Errorf("db: falha ao criar o pool de conexões: %w", err)
	}

	openCtx, cancel := context.WithTimeout(ctx, settings.ConnectTimeout)
	defer cancel()
	if err := pool.Ping(openCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("db: PostgreSQL não respondeu ao ping inicial: %w", err)
	}

	return &Pool{Pool: pool}, nil
}

func (p *Pool) Ping(ctx context.Context) error {
	if p == nil || p.Pool == nil {
		return fmt.Errorf("db: pool não inicializado")
	}
	return p.Pool.Ping(ctx)
}

func (p *Pool) Close() {
	if p == nil || p.Pool == nil {
		return
	}
	p.Pool.Close()
}

func (p *Pool) Stats() Stats {
	if p == nil || p.Pool == nil {
		return Stats{}
	}
	stat := p.Pool.Stat()
	return Stats{
		MaxConns:             stat.MaxConns(),
		TotalConns:           stat.TotalConns(),
		AcquiredConns:        stat.AcquiredConns(),
		IdleConns:            stat.IdleConns(),
		ConstructingConns:    stat.ConstructingConns(),
		AcquireCount:         stat.AcquireCount(),
		EmptyAcquireCount:    stat.EmptyAcquireCount(),
		CanceledAcquireCount: stat.CanceledAcquireCount(),
		NewConnsCount:        stat.NewConnsCount(),
	}
}

func (p *Pool) ServerVersion(ctx context.Context) (string, error) {
	if p == nil || p.Pool == nil {
		return "", fmt.Errorf("db: pool não inicializado")
	}
	var version string
	if err := p.Pool.QueryRow(ctx, "show server_version").Scan(&version); err != nil {
		return "", err
	}
	return strings.TrimSpace(version), nil
}
