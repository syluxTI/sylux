package settings

import (
	"net/mail"
	"net/url"
	"strings"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

const (
	maxTTLSeconds          = 604800
	maxSessionMinutes      = 43200
	minSessionMinutes      = 5
	maxRateLimitWindow     = 86400
	maxRetentionDays       = 3650
	maxAttemptsCeiling     = 50
	maxWorkerConcurrency   = 512
	maxOutboxBatchSize     = 1000
	maxBackoffSeconds      = 86400
	maxTextLength          = 200
	maxRateLimitRuleCount  = 100
	maxCacheKeyPrefixChars = 64
)

type validator interface {
	validate() []httpx.ErrorDetail
}

func detail(field, message string) httpx.ErrorDetail {
	return httpx.ErrorDetail{Field: field, Message: message}
}

func enumOf(value string, allowed []string) bool {
	for _, candidate := range allowed {
		if candidate == value {
			return true
		}
	}
	return false
}

func checkEnum(field string, value *string, allowed []string) []httpx.ErrorDetail {
	if value == nil {
		return nil
	}
	if !enumOf(*value, allowed) {
		return []httpx.ErrorDetail{detail(field, "Valor fora do conjunto permitido: "+strings.Join(allowed, ", ")+".")}
	}
	return nil
}

func checkRange(field string, value *int, min, max int) []httpx.ErrorDetail {
	if value == nil {
		return nil
	}
	if *value < min || *value > max {
		return []httpx.ErrorDetail{detail(field, "Valor fora da faixa aceita.")}
	}
	return nil
}

func checkText(field string, value *string, max int) []httpx.ErrorDetail {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return []httpx.ErrorDetail{detail(field, "Texto vazio não é um valor válido; envie null para remover.")}
	}
	if len(trimmed) > max {
		return []httpx.ErrorDetail{detail(field, "Texto excede o tamanho máximo.")}
	}
	*value = trimmed
	return nil
}

func checkHTTPURL(field string, value *string) []httpx.ErrorDetail {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return []httpx.ErrorDetail{detail(field, "Endereço vazio não é um valor válido; envie null para remover.")}
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return []httpx.ErrorDetail{detail(field, "Informe um endereço http ou https completo.")}
	}
	*value = strings.TrimRight(trimmed, "/")
	return nil
}

func (g *PlatformIdentity) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkText("platform.name", g.Name, maxTextLength)...)
	out = append(out, checkEnum("platform.environment", g.Environment, Environments)...)
	out = append(out, checkHTTPURL("platform.publicUrl", g.PublicURL)...)
	if g.SupportEmail != nil {
		trimmed := strings.TrimSpace(*g.SupportEmail)
		if trimmed == "" {
			out = append(out, detail("platform.supportEmail", "E-mail vazio não é um valor válido; envie null para remover."))
		} else if _, err := mail.ParseAddress(trimmed); err != nil {
			out = append(out, detail("platform.supportEmail", "Informe um endereço de e-mail válido."))
		} else {
			*g.SupportEmail = trimmed
		}
	}
	if g.Timezone != nil {
		trimmed := strings.TrimSpace(*g.Timezone)
		if trimmed == "" || len(trimmed) > 64 || !isTimezoneToken(trimmed) {
			out = append(out, detail("platform.timezone", "Informe um identificador IANA, por exemplo America/Sao_Paulo."))
		} else {
			*g.Timezone = trimmed
		}
	}
	return out
}

func isTimezoneToken(value string) bool {
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z':
		case r >= 'A' && r <= 'Z':
		case r >= '0' && r <= '9':
		case r == '/' || r == '_' || r == '-' || r == '+':
		default:
			return false
		}
	}
	return true
}

func (g *CacheGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	if g.TTL != nil {
		out = append(out, checkRange("cache.ttl.settingsSeconds", g.TTL.SettingsSeconds, 1, maxTTLSeconds)...)
		out = append(out, checkRange("cache.ttl.productSummarySeconds", g.TTL.ProductSummarySeconds, 1, maxTTLSeconds)...)
		out = append(out, checkRange("cache.ttl.dashboardMetricsSeconds", g.TTL.DashboardMetricsSeconds, 1, maxTTLSeconds)...)
		out = append(out, checkRange("cache.ttl.integrationMetadataSeconds", g.TTL.IntegrationMetadataSeconds, 1, maxTTLSeconds)...)
	}
	out = append(out, checkEnum("cache.invalidationPolicy", g.InvalidationPolicy, CacheInvalidationPolicy)...)
	out = append(out, checkText("cache.keyPrefix", g.KeyPrefix, maxCacheKeyPrefixChars)...)
	return out
}

func (g *SessionGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkRange("session.durationMinutes", g.DurationMinutes, minSessionMinutes, maxSessionMinutes)...)
	out = append(out, checkRange("session.inactivityTimeoutMinutes", g.InactivityTimeoutMinutes, 1, maxSessionMinutes)...)
	out = append(out, checkRange("session.maxConcurrentSessions", g.MaxConcurrentSessions, 1, 100)...)
	if g.DurationMinutes != nil && g.InactivityTimeoutMinutes != nil && *g.InactivityTimeoutMinutes > *g.DurationMinutes {
		out = append(out, detail(
			"session.inactivityTimeoutMinutes",
			"A inatividade tolerada não pode exceder a duração total da sessão.",
		))
	}
	return out
}

func (g *RateLimitGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkRange("rateLimit.loginWindowSeconds", g.LoginWindowSeconds, 1, maxRateLimitWindow)...)
	out = append(out, checkRange("rateLimit.loginLimit", g.LoginLimit, 1, 100000)...)
	out = append(out, checkRange("rateLimit.writeWindowSeconds", g.WriteWindowSeconds, 1, maxRateLimitWindow)...)
	out = append(out, checkRange("rateLimit.writeLimit", g.WriteLimit, 1, 100000)...)
	if len(g.Rules) > maxRateLimitRuleCount {
		out = append(out, detail("rateLimit.rules", "Excedeu o número máximo de regras."))
		return out
	}
	seen := make(map[string]struct{}, len(g.Rules))
	for i := range g.Rules {
		field := "rateLimit.rules"
		route := strings.TrimSpace(g.Rules[i].Route)
		if route == "" || !strings.HasPrefix(route, "/") || len(route) > maxTextLength {
			out = append(out, detail(field, "Cada regra precisa de uma rota iniciada por barra."))
			continue
		}
		if _, duplicated := seen[route]; duplicated {
			out = append(out, detail(field, "Rota repetida em mais de uma regra: "+route+"."))
			continue
		}
		seen[route] = struct{}{}
		g.Rules[i].Route = route
		out = append(out, checkRange(field, g.Rules[i].WindowSeconds, 1, maxRateLimitWindow)...)
		out = append(out, checkRange(field, g.Rules[i].Limit, 1, 100000)...)
	}
	return out
}

func (g *RetentionGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkRange("retention.logRetentionDays", g.LogRetentionDays, 1, maxRetentionDays)...)
	out = append(out, checkRange("retention.auditRetentionDays", g.AuditRetentionDays, 1, maxRetentionDays)...)
	out = append(out, checkRange("retention.archiveAfterDays", g.ArchiveAfterDays, 1, maxRetentionDays)...)
	out = append(out, checkText("retention.archiveTarget", g.ArchiveTarget, maxTextLength)...)
	if g.ArchiveAfterDays != nil && g.AuditRetentionDays != nil && *g.ArchiveAfterDays > *g.AuditRetentionDays {
		out = append(out, detail(
			"retention.archiveAfterDays",
			"O arquivamento precisa ocorrer antes do descarte da auditoria.",
		))
	}
	return out
}

func (g *ProcessingGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkRange("processing.workerConcurrency", g.WorkerConcurrency, 1, maxWorkerConcurrency)...)
	out = append(out, checkRange("processing.maxAttempts", g.MaxAttempts, 1, maxAttemptsCeiling)...)
	out = append(out, checkEnum("processing.backoffStrategy", g.BackoffStrategy, BackoffStrategies)...)
	out = append(out, checkRange("processing.backoffBaseSeconds", g.BackoffBaseSeconds, 1, maxBackoffSeconds)...)
	out = append(out, checkRange("processing.backoffMaxSeconds", g.BackoffMaxSeconds, 1, maxBackoffSeconds)...)
	out = append(out, checkRange("processing.outboxBatchSize", g.OutboxBatchSize, 1, maxOutboxBatchSize)...)
	if g.BackoffBaseSeconds != nil && g.BackoffMaxSeconds != nil && *g.BackoffMaxSeconds < *g.BackoffBaseSeconds {
		out = append(out, detail(
			"processing.backoffMaxSeconds",
			"O teto do backoff não pode ser menor que a base.",
		))
	}
	return out
}

func (g *ObservabilityGroup) validate() []httpx.ErrorDetail {
	var out []httpx.ErrorDetail
	out = append(out, checkEnum("observability.logLevel", g.LogLevel, LogLevels)...)
	if g.TracingSampleRate != nil && (*g.TracingSampleRate < 0 || *g.TracingSampleRate > 1) {
		out = append(out, detail("observability.tracingSampleRate", "A taxa de amostragem fica entre 0 e 1."))
	}
	return out
}
