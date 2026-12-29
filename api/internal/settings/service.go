package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"sort"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/syluxTI/sylux-api/internal/audit"
	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

const (
	CacheKey          = "settings:platform"
	DefaultCacheTTL   = 60 * time.Second
	auditEntityType   = "platform_settings"
	auditEventUpdated = "settings.updated"
	auditEventRemoved = "settings.removed"
)

var ErrNoAuditRecorder = errors.New("settings: gravador de auditoria não fornecido")

type Service struct {
	db       DB
	cache    cache.Cache
	recorder audit.Recorder
}

func NewService(db DB, store cache.Cache, recorder audit.Recorder) *Service {
	return &Service{db: db, cache: store, recorder: recorder}
}

func (s *Service) Get(ctx context.Context) (PlatformSettings, error) {
	if cached, ok := s.fromCache(ctx); ok {
		return cached, nil
	}
	current, err := s.read(ctx)
	if err != nil {
		return PlatformSettings{}, err
	}
	s.toCache(ctx, current)
	return current, nil
}

func (s *Service) Update(ctx context.Context, body []byte, actor, correlationID string) (PlatformSettings, error) {
	if s.recorder == nil {
		return PlatformSettings{}, httpx.Internal("Configuração de auditoria ausente no serviço de configurações.", ErrNoAuditRecorder)
	}

	patch := map[string]json.RawMessage{}
	if len(bytes.TrimSpace(body)) > 0 {
		if err := json.Unmarshal(body, &patch); err != nil {
			return PlatformSettings{}, httpx.Validation("Corpo da requisição não é um objeto JSON válido.")
		}
	}

	requested, details := selectGroups(patch)
	if len(details) > 0 {
		return PlatformSettings{}, httpx.Validation("Há campos inválidos na configuração enviada.", details...)
	}
	if len(requested) == 0 {
		return PlatformSettings{}, httpx.Validation("Nenhum grupo de configuração foi enviado.")
	}

	var author *string
	if actor != "" {
		author = &actor
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PlatformSettings{}, httpx.Internal("Não foi possível abrir a transação de configuração.", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var invalid []httpx.ErrorDetail
	for _, key := range requested {
		raw := patch[key]
		var (
			changed  bool
			before   map[string]any
			after    map[string]any
			groupErr error
		)
		switch key {
		case GroupPlatform:
			changed, before, after, groupErr = applyGroup[PlatformIdentity, *PlatformIdentity](ctx, tx, key, raw, author)
		case GroupCache:
			changed, before, after, groupErr = applyGroup[CacheGroup, *CacheGroup](ctx, tx, key, raw, author)
		case GroupSession:
			changed, before, after, groupErr = applyGroup[SessionGroup, *SessionGroup](ctx, tx, key, raw, author)
		case GroupRateLimit:
			changed, before, after, groupErr = applyGroup[RateLimitGroup, *RateLimitGroup](ctx, tx, key, raw, author)
		case GroupRetention:
			changed, before, after, groupErr = applyGroup[RetentionGroup, *RetentionGroup](ctx, tx, key, raw, author)
		case GroupProcessing:
			changed, before, after, groupErr = applyGroup[ProcessingGroup, *ProcessingGroup](ctx, tx, key, raw, author)
		case GroupObservability:
			changed, before, after, groupErr = applyGroup[ObservabilityGroup, *ObservabilityGroup](ctx, tx, key, raw, author)
		}
		if groupErr != nil {
			var apiErr *httpx.APIError
			if errors.As(groupErr, &apiErr) && apiErr.Code == httpx.CodeValidation {
				invalid = append(invalid, apiErr.Details...)
				continue
			}
			return PlatformSettings{}, groupErr
		}
		if !changed {
			continue
		}
		eventType := auditEventUpdated
		if after == nil {
			eventType = auditEventRemoved
		}
		entry := audit.Entry{
			Product:       string(audit.ProductSylux),
			EventType:     eventType,
			EntityID:      key,
			EntityType:    auditEntityType,
			Actor:         actor,
			Result:        audit.ResultSuccess,
			CorrelationID: auditCorrelationID(correlationID),
			Metadata:      map[string]any{"group": key, "requestCorrelationId": correlationID},
		}
		if before != nil {
			entry.Before = before
		}
		if after != nil {
			entry.After = after
		}
		if _, err := s.recorder.Record(ctx, tx, entry); err != nil {
			return PlatformSettings{}, err
		}
	}

	if len(invalid) > 0 {
		return PlatformSettings{}, httpx.Validation("Há campos inválidos na configuração enviada.", invalid...)
	}

	if err := tx.Commit(ctx); err != nil {
		return PlatformSettings{}, httpx.Internal("Não foi possível concluir a gravação da configuração.", err)
	}

	s.invalidate(ctx)

	current, err := s.read(ctx)
	if err != nil {
		return PlatformSettings{}, err
	}
	s.toCache(ctx, current)
	return current, nil
}

func auditCorrelationID(raw string) string {
	if _, err := uuid.Parse(raw); err != nil {
		return ""
	}
	return raw
}

func selectGroups(patch map[string]json.RawMessage) ([]string, []httpx.ErrorDetail) {
	known := make(map[string]struct{}, len(GroupKeys))
	for _, key := range GroupKeys {
		known[key] = struct{}{}
	}

	var (
		requested []string
		details   []httpx.ErrorDetail
	)
	unknown := make([]string, 0)
	for key := range patch {
		if key == "updatedAt" || key == "updatedBy" {
			continue
		}
		if _, ok := known[key]; !ok {
			unknown = append(unknown, key)
			continue
		}
		requested = append(requested, key)
	}
	sort.Strings(unknown)
	for _, key := range unknown {
		details = append(details, detail(key, "Grupo de configuração desconhecido."))
	}
	sort.Slice(requested, func(i, j int) bool {
		return groupOrder(requested[i]) < groupOrder(requested[j])
	})
	return requested, details
}

func groupOrder(key string) int {
	for index, candidate := range GroupKeys {
		if candidate == key {
			return index
		}
	}
	return len(GroupKeys)
}

func applyGroup[T any, PT interface {
	*T
	validator
}](
	ctx context.Context,
	tx pgx.Tx,
	key string,
	raw json.RawMessage,
	author *string,
) (bool, map[string]any, map[string]any, error) {
	currentRaw, exists, err := loadGroupForUpdate(ctx, tx, key)
	if err != nil {
		return false, nil, nil, httpx.Internal("Não foi possível ler a configuração atual.", err)
	}

	var before map[string]any
	if exists {
		before = toMap(currentRaw)
	}

	if isJSONNull(raw) {
		if !exists {
			return false, nil, nil, nil
		}
		if err := deleteGroup(ctx, tx, key); err != nil {
			return false, nil, nil, httpx.Internal("Não foi possível remover a configuração.", err)
		}
		return true, before, nil, nil
	}

	value := PT(new(T))
	if exists {
		if err := json.Unmarshal(currentRaw, value); err != nil {
			return false, nil, nil, httpx.Internal("Configuração armazenada em formato inválido.", err)
		}
	}

	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil {
		return false, nil, nil, httpx.Validation(
			"Há campos inválidos na configuração enviada.",
			detail(key, "Objeto inválido ou com campo desconhecido."),
		)
	}

	if details := value.validate(); len(details) > 0 {
		return false, nil, nil, httpx.Validation("Há campos inválidos na configuração enviada.", details...)
	}

	encoded, err := json.Marshal(value)
	if err != nil {
		return false, nil, nil, httpx.Internal("Não foi possível serializar a configuração.", err)
	}
	if exists && jsonEqual(currentRaw, encoded) {
		return false, nil, nil, nil
	}
	if err := upsertGroup(ctx, tx, key, encoded, author); err != nil {
		return false, nil, nil, httpx.Internal("Não foi possível gravar a configuração.", err)
	}
	return true, before, toMap(encoded), nil
}

func (s *Service) read(ctx context.Context) (PlatformSettings, error) {
	stored, err := loadGroups(ctx, s.db)
	if err != nil {
		return PlatformSettings{}, httpx.Internal("Não foi possível ler as configurações da plataforma.", err)
	}

	out := PlatformSettings{}
	var (
		newest time.Time
		author *string
	)
	for key, group := range stored {
		if group.UpdatedAt.After(newest) {
			newest = group.UpdatedAt
			author = group.UpdatedBy
		}
		switch key {
		case GroupPlatform:
			out.Platform = decodeGroup[PlatformIdentity](group.Value)
		case GroupCache:
			out.Cache = decodeGroup[CacheGroup](group.Value)
		case GroupSession:
			out.Session = decodeGroup[SessionGroup](group.Value)
		case GroupRateLimit:
			out.RateLimit = decodeGroup[RateLimitGroup](group.Value)
		case GroupRetention:
			out.Retention = decodeGroup[RetentionGroup](group.Value)
		case GroupProcessing:
			out.Processing = decodeGroup[ProcessingGroup](group.Value)
		case GroupObservability:
			out.Observability = decodeGroup[ObservabilityGroup](group.Value)
		}
	}
	if !newest.IsZero() {
		stamp := newest.UTC().Format(time.RFC3339Nano)
		out.UpdatedAt = &stamp
		out.UpdatedBy = author
	}
	return out, nil
}

func decodeGroup[T any](raw json.RawMessage) *T {
	if isJSONNull(raw) {
		return nil
	}
	value := new(T)
	if err := json.Unmarshal(raw, value); err != nil {
		return nil
	}
	return value
}

func (s *Service) cacheReady() bool {
	return s.cache != nil && s.cache.Enabled()
}

func (s *Service) fromCache(ctx context.Context) (PlatformSettings, bool) {
	if !s.cacheReady() {
		return PlatformSettings{}, false
	}
	var out PlatformSettings
	found, err := s.cache.Get(ctx, CacheKey, &out)
	if err != nil || !found {
		return PlatformSettings{}, false
	}
	return out, true
}

func (s *Service) toCache(ctx context.Context, value PlatformSettings) {
	if !s.cacheReady() {
		return
	}
	ttl := DefaultCacheTTL
	if seconds, ok := value.SettingsCacheSeconds(); ok && seconds > 0 {
		ttl = time.Duration(seconds) * time.Second
	}
	_ = s.cache.Set(ctx, CacheKey, value, ttl)
}

func (s *Service) invalidate(ctx context.Context) {
	if !s.cacheReady() {
		return
	}
	_ = s.cache.Delete(ctx, CacheKey)
}

func isJSONNull(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null"))
}

func jsonEqual(left, right json.RawMessage) bool {
	var a, b any
	if err := json.Unmarshal(left, &a); err != nil {
		return false
	}
	if err := json.Unmarshal(right, &b); err != nil {
		return false
	}
	leftCanonical, err := json.Marshal(a)
	if err != nil {
		return false
	}
	rightCanonical, err := json.Marshal(b)
	if err != nil {
		return false
	}
	return bytes.Equal(leftCanonical, rightCanonical)
}

func toMap(raw json.RawMessage) map[string]any {
	if isJSONNull(raw) {
		return nil
	}
	out := map[string]any{}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil
	}
	return out
}
