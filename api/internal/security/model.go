package security

import "github.com/syluxTI/sylux-api/internal/middleware"

type RateLimitSource interface {
	Snapshot() []middleware.RateLimitSnapshot
}

type AdminSessionInfo struct {
	ID         string  `json:"id"`
	Current    bool    `json:"current"`
	CreatedAt  string  `json:"createdAt"`
	LastSeenAt string  `json:"lastSeenAt"`
	ExpiresAt  string  `json:"expiresAt"`
	IP         *string `json:"ip"`
	UserAgent  *string `json:"userAgent"`
	Location   *string `json:"location"`
}

type AuthEvent struct {
	ID            string  `json:"id"`
	Kind          string  `json:"kind"`
	OccurredAt    string  `json:"occurredAt"`
	IP            *string `json:"ip"`
	UserAgent     *string `json:"userAgent"`
	Reason        *string `json:"reason"`
	CorrelationID *string `json:"correlationId"`
}

type RateLimitRule struct {
	Route         string  `json:"route"`
	WindowSeconds int     `json:"windowSeconds"`
	Limit         int     `json:"limit"`
	Used          *int    `json:"used"`
	Blocked       *int    `json:"blocked"`
	ResetsAt      *string `json:"resetsAt"`
}

type SecurityPosture struct {
	HTTPSEnforced    *bool    `json:"httpsEnforced"`
	PasswordHash     *string  `json:"passwordHash"`
	CookieSecure     *bool    `json:"cookieSecure"`
	CookieHTTPOnly   *bool    `json:"cookieHttpOnly"`
	CookieSameSite   *string  `json:"cookieSameSite"`
	CSRFProtection   *bool    `json:"csrfProtection"`
	CORSOrigins      []string `json:"corsOrigins"`
	LeastPrivilegeDB *bool    `json:"leastPrivilegeDb"`
	SecretsRotatedAt *string  `json:"secretsRotatedAt"`
}
