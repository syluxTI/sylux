package config

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"
)

type Environment string

const (
	EnvironmentDevelopment Environment = "development"
	EnvironmentStaging     Environment = "staging"
	EnvironmentProduction  Environment = "production"
)

const (
	DefaultPort              = "8080"
	DefaultCookieName        = "sylux_session"
	DefaultCachePrefix       = "sylux"
	DefaultCacheTTL          = 60 * time.Second
	DefaultSessionTTL        = 12 * time.Hour
	DefaultRequestTimeout    = 20 * time.Second
	DefaultShutdownTimeout   = 20 * time.Second
	DefaultRateLimitWindow   = time.Minute
	DefaultRateLimitRequests = 120
	DefaultDBMaxConns        = 10
	DefaultDBMinConns        = 1
	DefaultDBConnLifetime    = time.Hour
	DefaultDBConnIdleTime    = 30 * time.Minute
	DefaultDBHealthCheck     = time.Minute
	DefaultDBConnectTimeout  = 10 * time.Second
	DefaultReadinessTimeout  = 2 * time.Second
)

type Config struct {
	Port    string
	Env     Environment
	Version string

	LogLevel slog.Level

	DatabaseURL         string
	DBMaxConns          int32
	DBMinConns          int32
	DBMaxConnLifetime   time.Duration
	DBMaxConnIdleTime   time.Duration
	DBHealthCheckPeriod time.Duration
	DBConnectTimeout    time.Duration

	RedisURL        string
	CachePrefix     string
	CacheDefaultTTL time.Duration

	AdminPasswordHash string
	SessionSecret     string
	SessionTTL        time.Duration
	CookieName        string
	CookieDomain      string

	RateLimitWindow   time.Duration
	RateLimitRequests int

	RequestTimeout   time.Duration
	ReadinessTimeout time.Duration
	ShutdownTimeout  time.Duration

	TrustedProxies []string

	corsOrigins []string
}

func Load() (*Config, error) {
	env, err := readEnvironment("SYLUX_ENV", EnvironmentDevelopment)
	if err != nil {
		return nil, err
	}

	level, err := readLogLevel("SYLUX_LOG_LEVEL", slog.LevelInfo)
	if err != nil {
		return nil, err
	}

	port, err := readPort("PORT", DefaultPort)
	if err != nil {
		return nil, err
	}

	cfg := &Config{
		Port:              port,
		Env:               env,
		Version:           readString("SYLUX_VERSION", "dev"),
		LogLevel:          level,
		DatabaseURL:       readString("DATABASE_URL", ""),
		RedisURL:          readString("REDIS_URL", ""),
		CachePrefix:       readString("SYLUX_CACHE_PREFIX", DefaultCachePrefix),
		AdminPasswordHash: readString("SYLUX_ADMIN_PASSWORD_HASH", ""),
		SessionSecret:     readString("SYLUX_SESSION_SECRET", ""),
		CookieName:        readString("SYLUX_COOKIE_NAME", DefaultCookieName),
		CookieDomain:      readString("SYLUX_COOKIE_DOMAIN", ""),
		corsOrigins:       splitOrigins(readString("SYLUX_CORS_ORIGINS", "")),
	}

	numbers := []struct {
		key    string
		target *int32
		value  int32
	}{
		{"SYLUX_DB_MAX_CONNS", &cfg.DBMaxConns, DefaultDBMaxConns},
		{"SYLUX_DB_MIN_CONNS", &cfg.DBMinConns, DefaultDBMinConns},
	}
	for _, item := range numbers {
		parsed, err := readInt(item.key, int(item.value), 1, 1000)
		if err != nil {
			return nil, err
		}
		*item.target = int32(parsed)
	}
	if cfg.DBMinConns > cfg.DBMaxConns {
		cfg.DBMinConns = cfg.DBMaxConns
	}

	durations := []struct {
		key    string
		target *time.Duration
		value  time.Duration
	}{
		{"SYLUX_DB_CONN_LIFETIME", &cfg.DBMaxConnLifetime, DefaultDBConnLifetime},
		{"SYLUX_DB_CONN_IDLE_TIME", &cfg.DBMaxConnIdleTime, DefaultDBConnIdleTime},
		{"SYLUX_DB_HEALTHCHECK_PERIOD", &cfg.DBHealthCheckPeriod, DefaultDBHealthCheck},
		{"SYLUX_DB_CONNECT_TIMEOUT", &cfg.DBConnectTimeout, DefaultDBConnectTimeout},
		{"SYLUX_CACHE_TTL", &cfg.CacheDefaultTTL, DefaultCacheTTL},
		{"SYLUX_SESSION_TTL", &cfg.SessionTTL, DefaultSessionTTL},
		{"SYLUX_RATE_LIMIT_WINDOW", &cfg.RateLimitWindow, DefaultRateLimitWindow},
		{"SYLUX_REQUEST_TIMEOUT", &cfg.RequestTimeout, DefaultRequestTimeout},
		{"SYLUX_READINESS_TIMEOUT", &cfg.ReadinessTimeout, DefaultReadinessTimeout},
		{"SYLUX_SHUTDOWN_TIMEOUT", &cfg.ShutdownTimeout, DefaultShutdownTimeout},
	}
	for _, item := range durations {
		parsed, err := readDuration(item.key, item.value)
		if err != nil {
			return nil, err
		}
		*item.target = parsed
	}

	requests, err := readInt("SYLUX_RATE_LIMIT_REQUESTS", DefaultRateLimitRequests, 1, 1000000)
	if err != nil {
		return nil, err
	}
	cfg.RateLimitRequests = requests
	cfg.TrustedProxies = splitList(readString("SYLUX_TRUSTED_PROXIES", ""))

	if err := cfg.validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

func (c *Config) validate() error {
	var problems []error

	if c.IsProduction() {
		required := []struct {
			key   string
			value string
		}{
			{"DATABASE_URL", c.DatabaseURL},
			{"SYLUX_ADMIN_PASSWORD_HASH", c.AdminPasswordHash},
			{"SYLUX_SESSION_SECRET", c.SessionSecret},
		}
		for _, item := range required {
			if strings.TrimSpace(item.value) == "" {
				problems = append(problems, fmt.Errorf("variável de ambiente obrigatória ausente em produção: %s", item.key))
			}
		}
		if len(c.corsOrigins) == 0 {
			problems = append(problems, errors.New("variável de ambiente obrigatória ausente em produção: SYLUX_CORS_ORIGINS"))
		}
	}

	if c.AdminPasswordHash != "" && !strings.HasPrefix(c.AdminPasswordHash, "$argon2id$") {
		problems = append(problems, errors.New("SYLUX_ADMIN_PASSWORD_HASH deve estar no formato PHC de Argon2id ($argon2id$...)"))
	}
	if c.SessionSecret != "" && len(c.SessionSecret) < 32 {
		problems = append(problems, errors.New("SYLUX_SESSION_SECRET deve ter ao menos 32 caracteres"))
	}

	return errors.Join(problems...)
}

func (c *Config) IsProduction() bool {
	return c.Env == EnvironmentProduction
}

func (c *Config) IsDevelopment() bool {
	return c.Env == EnvironmentDevelopment
}

func (c *Config) CacheEnabled() bool {
	return strings.TrimSpace(c.RedisURL) != ""
}

func (c *Config) DatabaseConfigured() bool {
	return strings.TrimSpace(c.DatabaseURL) != ""
}

func (c *Config) CORSOrigins() []string {
	out := make([]string, len(c.corsOrigins))
	copy(out, c.corsOrigins)
	return out
}

func (c *Config) Addr() string {
	return ":" + c.Port
}

func (c *Config) CookieSecure() bool {
	return !c.IsDevelopment()
}

func readString(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}

func readPort(key, fallback string) (string, error) {
	raw := readString(key, fallback)
	number, err := strconv.Atoi(raw)
	if err != nil || number < 1 || number > 65535 {
		return "", fmt.Errorf("%s inválida: %q não é uma porta TCP válida", key, raw)
	}
	return strconv.Itoa(number), nil
}

func readInt(key string, fallback, min, max int) (int, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback, nil
	}
	number, err := strconv.Atoi(raw)
	if err != nil {
		return 0, fmt.Errorf("%s inválida: %q não é um número inteiro", key, raw)
	}
	if number < min || number > max {
		return 0, fmt.Errorf("%s inválida: %d fora do intervalo aceito [%d, %d]", key, number, min, max)
	}
	return number, nil
}

func readDuration(key string, fallback time.Duration) (time.Duration, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback, nil
	}
	parsed, err := time.ParseDuration(raw)
	if err != nil {
		return 0, fmt.Errorf("%s inválida: %q não é uma duração válida (exemplos: 30s, 5m, 1h)", key, raw)
	}
	if parsed <= 0 {
		return 0, fmt.Errorf("%s inválida: a duração deve ser positiva", key)
	}
	return parsed, nil
}

func readEnvironment(key string, fallback Environment) (Environment, error) {
	raw := strings.ToLower(readString(key, string(fallback)))
	switch Environment(raw) {
	case EnvironmentDevelopment, EnvironmentStaging, EnvironmentProduction:
		return Environment(raw), nil
	default:
		return "", fmt.Errorf("%s inválida: %q não é um ambiente aceito (development, staging, production)", key, raw)
	}
}

func readLogLevel(key string, fallback slog.Level) (slog.Level, error) {
	raw := strings.ToLower(readString(key, ""))
	switch raw {
	case "":
		return fallback, nil
	case "debug":
		return slog.LevelDebug, nil
	case "info":
		return slog.LevelInfo, nil
	case "warn", "warning":
		return slog.LevelWarn, nil
	case "error":
		return slog.LevelError, nil
	default:
		return 0, fmt.Errorf("%s inválida: %q não é um nível aceito (debug, info, warn, error)", key, raw)
	}
}

func splitList(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func splitOrigins(raw string) []string {
	parts := splitList(raw)
	out := make([]string, 0, len(parts))
	seen := make(map[string]struct{}, len(parts))
	for _, part := range parts {
		origin := strings.TrimRight(part, "/")
		if origin == "" {
			continue
		}
		key := strings.ToLower(origin)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, origin)
	}
	return out
}
