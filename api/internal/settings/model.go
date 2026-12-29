package settings

const (
	GroupPlatform      = "platform"
	GroupCache         = "cache"
	GroupSession       = "session"
	GroupRateLimit     = "rateLimit"
	GroupRetention     = "retention"
	GroupProcessing    = "processing"
	GroupObservability = "observability"
)

var GroupKeys = []string{
	GroupPlatform,
	GroupCache,
	GroupSession,
	GroupRateLimit,
	GroupRetention,
	GroupProcessing,
	GroupObservability,
}

var (
	Environments            = []string{"development", "staging", "production"}
	CacheInvalidationPolicy = []string{"on-write", "ttl-only", "manual"}
	BackoffStrategies       = []string{"fixed", "linear", "exponential"}
	LogLevels               = []string{"debug", "info", "warn", "error"}
)

type PlatformIdentity struct {
	Name         *string `json:"name"`
	Environment  *string `json:"environment"`
	PublicURL    *string `json:"publicUrl"`
	SupportEmail *string `json:"supportEmail"`
	Timezone     *string `json:"timezone"`
}

type CacheTTL struct {
	SettingsSeconds            *int `json:"settingsSeconds"`
	ProductSummarySeconds      *int `json:"productSummarySeconds"`
	DashboardMetricsSeconds    *int `json:"dashboardMetricsSeconds"`
	IntegrationMetadataSeconds *int `json:"integrationMetadataSeconds"`
}

type CacheGroup struct {
	TTL                  *CacheTTL `json:"ttl"`
	InvalidationPolicy   *string   `json:"invalidationPolicy"`
	KeyPrefix            *string   `json:"keyPrefix"`
	StaleWhileRevalidate *bool     `json:"staleWhileRevalidate"`
}

type SessionGroup struct {
	DurationMinutes          *int  `json:"durationMinutes"`
	InactivityTimeoutMinutes *int  `json:"inactivityTimeoutMinutes"`
	MaxConcurrentSessions    *int  `json:"maxConcurrentSessions"`
	RenewOnActivity          *bool `json:"renewOnActivity"`
}

type RateLimitRule struct {
	Route         string `json:"route"`
	WindowSeconds *int   `json:"windowSeconds"`
	Limit         *int   `json:"limit"`
}

type RateLimitGroup struct {
	Enabled            *bool           `json:"enabled"`
	LoginWindowSeconds *int            `json:"loginWindowSeconds"`
	LoginLimit         *int            `json:"loginLimit"`
	WriteWindowSeconds *int            `json:"writeWindowSeconds"`
	WriteLimit         *int            `json:"writeLimit"`
	Rules              []RateLimitRule `json:"rules"`
}

type RetentionGroup struct {
	LogRetentionDays   *int    `json:"logRetentionDays"`
	AuditRetentionDays *int    `json:"auditRetentionDays"`
	ArchiveAfterDays   *int    `json:"archiveAfterDays"`
	ArchiveTarget      *string `json:"archiveTarget"`
	PurgeEnabled       *bool   `json:"purgeEnabled"`
}

type ProcessingGroup struct {
	WorkerConcurrency  *int    `json:"workerConcurrency"`
	MaxAttempts        *int    `json:"maxAttempts"`
	BackoffStrategy    *string `json:"backoffStrategy"`
	BackoffBaseSeconds *int    `json:"backoffBaseSeconds"`
	BackoffMaxSeconds  *int    `json:"backoffMaxSeconds"`
	OutboxBatchSize    *int    `json:"outboxBatchSize"`
}

type ObservabilityGroup struct {
	LogLevel          *string  `json:"logLevel"`
	TracingSampleRate *float64 `json:"tracingSampleRate"`
	MetricsEnabled    *bool    `json:"metricsEnabled"`
}

type PlatformSettings struct {
	Platform      *PlatformIdentity   `json:"platform"`
	Cache         *CacheGroup         `json:"cache"`
	Session       *SessionGroup       `json:"session"`
	RateLimit     *RateLimitGroup     `json:"rateLimit"`
	Retention     *RetentionGroup     `json:"retention"`
	Processing    *ProcessingGroup    `json:"processing"`
	Observability *ObservabilityGroup `json:"observability"`
	UpdatedAt     *string             `json:"updatedAt"`
	UpdatedBy     *string             `json:"updatedBy"`
}

func (s PlatformSettings) SettingsCacheSeconds() (int, bool) {
	if s.Cache == nil || s.Cache.TTL == nil || s.Cache.TTL.SettingsSeconds == nil {
		return 0, false
	}
	return *s.Cache.TTL.SettingsSeconds, true
}

func (s PlatformSettings) ProductSummarySeconds() (int, bool) {
	if s.Cache == nil || s.Cache.TTL == nil || s.Cache.TTL.ProductSummarySeconds == nil {
		return 0, false
	}
	return *s.Cache.TTL.ProductSummarySeconds, true
}

func (s PlatformSettings) DashboardMetricsSeconds() (int, bool) {
	if s.Cache == nil || s.Cache.TTL == nil || s.Cache.TTL.DashboardMetricsSeconds == nil {
		return 0, false
	}
	return *s.Cache.TTL.DashboardMetricsSeconds, true
}
