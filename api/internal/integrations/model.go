package integrations

import "time"

const (
	StateUnconfigured = "unconfigured"
	StateChecking     = "checking"
	StateOnline       = "online"
	StateDegraded     = "degraded"
	StateOffline      = "offline"
)

const (
	KindProduct        = "product"
	KindInfrastructure = "infrastructure"
)

const (
	SettingURL     = "url"
	SettingText    = "text"
	SettingSecret  = "secret"
	SettingBoolean = "boolean"
	SettingNumber  = "number"
)

const (
	IDAquiles   = "aquiles"
	IDLoopgate  = "loopgate"
	IDHorsepass = "horsepass"
	IDPostgres  = "postgres"
	IDRedis     = "redis"
	IDWorker    = "worker"
)

type Check struct {
	Name      string  `json:"name"`
	State     string  `json:"state"`
	Detail    *string `json:"detail"`
	LatencyMs *int    `json:"latencyMs"`
}

type Setting struct {
	Key      string  `json:"key"`
	Label    string  `json:"label"`
	Kind     string  `json:"kind"`
	Required bool    `json:"required"`
	Present  bool    `json:"present"`
	Hint     *string `json:"hint"`
}

type Integration struct {
	ID               string    `json:"id"`
	Name             string    `json:"name"`
	Kind             string    `json:"kind"`
	State            string    `json:"state"`
	Configured       bool      `json:"configured"`
	BaseURL          *string   `json:"baseUrl"`
	LastCheckedAt    *string   `json:"lastCheckedAt"`
	LastSyncAt       *string   `json:"lastSyncAt"`
	LatencyMs        *int      `json:"latencyMs"`
	Version          *string   `json:"version"`
	Checks           []Check   `json:"checks"`
	RequiredSettings []Setting `json:"requiredSettings"`
}

type TestResult struct {
	OK        bool    `json:"ok"`
	CheckedAt string  `json:"checkedAt"`
	LatencyMs *int    `json:"latencyMs"`
	Checks    []Check `json:"checks"`
	Message   *string `json:"message"`
}

type ProductCredentials struct {
	ID         string
	Name       string
	Configured bool
	BaseURL    string
	Token      string
	LastSyncAt *time.Time
	Version    *string
}

type UpdateRequest struct {
	Settings map[string]any `json:"settings"`
}

func text(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func number(value int) *int {
	return &value
}

func stamp(value *time.Time) *string {
	if value == nil {
		return nil
	}
	formatted := value.UTC().Format(time.RFC3339Nano)
	return &formatted
}
