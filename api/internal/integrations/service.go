package integrations

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/syluxTI/sylux-api/internal/audit"
	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

const (
	ProbeTimeout      = 5 * time.Second
	maxSecretLength   = 4096
	auditEntityType   = "integration"
	auditEventUpdated = "integration.updated"
)

var ErrNoAuditRecorder = errors.New("integrations: gravador de auditoria não fornecido")

type Service struct {
	db       DB
	cache    cache.Cache
	cipher   *Cipher
	recorder audit.Recorder
	client   *http.Client
}

func NewService(
	db DB,
	store cache.Cache,
	secrets *Cipher,
	recorder audit.Recorder,
	client *http.Client,
) *Service {
	if client == nil {
		client = &http.Client{Timeout: ProbeTimeout}
	}
	return &Service{db: db, cache: store, cipher: secrets, recorder: recorder, client: client}
}

func (s *Service) cacheReady() bool {
	return s.cache != nil && s.cache.Enabled()
}

func (s *Service) List(ctx context.Context) ([]Integration, error) {
	rows, err := loadRows(ctx, s.db)
	if err != nil {
		return nil, httpx.Internal("Não foi possível ler o catálogo de integrações.", err)
	}
	keys, err := loadSecretKeys(ctx, s.db)
	if err != nil {
		return nil, httpx.Internal("Não foi possível ler o estado dos segredos das integrações.", err)
	}

	out := make([]Integration, 0, len(catalog))
	for _, entry := range catalog {
		out = append(out, s.build(ctx, entry, rows[entry.ID], keys[entry.ID]))
	}
	return out, nil
}

func (s *Service) Detail(ctx context.Context, id string) (Integration, error) {
	entry, ok := entryOf(id)
	if !ok {
		return Integration{}, httpx.NotFound("Integração desconhecida.")
	}
	current, found, err := loadRow(ctx, s.db, id)
	if err != nil {
		return Integration{}, httpx.Internal("Não foi possível ler a integração.", err)
	}
	if !found {
		return Integration{}, httpx.NotFound("Integração ausente do catálogo desta instalação.")
	}
	keys, err := loadSecretKeysFor(ctx, s.db, id)
	if err != nil {
		return Integration{}, httpx.Internal("Não foi possível ler o estado dos segredos da integração.", err)
	}
	return s.build(ctx, entry, current, keys), nil
}

func (s *Service) Update(
	ctx context.Context,
	id string,
	patch map[string]json.RawMessage,
	actor string,
	correlationID string,
) (Integration, error) {
	entry, ok := entryOf(id)
	if !ok {
		return Integration{}, httpx.NotFound("Integração desconhecida.")
	}
	if s.recorder == nil {
		return Integration{}, httpx.Internal("Configuração de auditoria ausente no serviço de integrações.", ErrNoAuditRecorder)
	}
	if s.cipher == nil {
		return Integration{}, httpx.Internal("Chave de cifragem de segredos indisponível.", ErrNoKeyMaterial)
	}

	changes, details := parsePatch(entry, patch)
	if len(details) > 0 {
		return Integration{}, httpx.Validation("Há campos inválidos na configuração da integração.", details...)
	}
	if len(changes) == 0 {
		return Integration{}, httpx.Validation("Nenhuma chave conhecida foi enviada em settings.")
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return Integration{}, httpx.Internal("Não foi possível abrir a transação da integração.", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	current, found, err := lockRow(ctx, tx, id)
	if err != nil {
		return Integration{}, httpx.Internal("Não foi possível ler a integração.", err)
	}
	if !found {
		return Integration{}, httpx.NotFound("Integração ausente do catálogo desta instalação.")
	}
	keys, err := lockSecretKeys(ctx, tx, id)
	if err != nil {
		return Integration{}, httpx.Internal("Não foi possível ler o estado dos segredos da integração.", err)
	}

	before := snapshot(current, keys)

	changedKeys := make([]string, 0, len(changes))
	for _, item := range changes {
		switch item.spec.Storage {
		case storeColumn:
			if err := writeBaseURL(ctx, tx, id, item.value); err != nil {
				return Integration{}, httpx.Internal("Não foi possível gravar o endereço da integração.", err)
			}
			current.BaseURL = item.value
		case storeSecret:
			if item.value == nil {
				if err := removeSecret(ctx, tx, id, item.spec.Key); err != nil {
					return Integration{}, httpx.Internal("Não foi possível remover o segredo da integração.", err)
				}
				delete(keys, item.spec.Key)
				break
			}
			sealed, err := s.cipher.Seal(id, item.spec.Key, *item.value)
			if err != nil {
				return Integration{}, httpx.Internal("Não foi possível cifrar o segredo da integração.", err)
			}
			if err := writeSecret(ctx, tx, id, item.spec.Key, sealed); err != nil {
				return Integration{}, httpx.Internal("Não foi possível gravar o segredo da integração.", err)
			}
			keys[item.spec.Key] = struct{}{}
		}
		changedKeys = append(changedKeys, item.spec.Key)
	}
	sort.Strings(changedKeys)

	configured := derivedConfigured(entry, current, keys, s.db != nil, s.cacheReady())
	if configured != current.Configured {
		if err := writeConfigured(ctx, tx, id, configured); err != nil {
			return Integration{}, httpx.Internal("Não foi possível atualizar o estado da integração.", err)
		}
		current.Configured = configured
		if !configured {
			state := StateUnconfigured
			current.LastState = &state
		}
	}

	after := snapshot(current, keys)
	if _, err := s.recorder.Record(ctx, tx, audit.Entry{
		Product:       string(audit.ProductSylux),
		EventType:     auditEventUpdated,
		EntityID:      id,
		EntityType:    auditEntityType,
		Actor:         actor,
		Result:        audit.ResultSuccess,
		CorrelationID: auditCorrelationID(correlationID),
		Before:        before,
		After:         after,
		Metadata: map[string]any{
			"changedKeys":          changedKeys,
			"requestCorrelationId": correlationID,
		},
	}); err != nil {
		return Integration{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return Integration{}, httpx.Internal("Não foi possível concluir a gravação da integração.", err)
	}

	return s.Detail(ctx, id)
}

func (s *Service) Test(ctx context.Context, id string) (TestResult, error) {
	entry, ok := entryOf(id)
	if !ok {
		return TestResult{}, httpx.NotFound("Integração desconhecida.")
	}
	_, found, err := loadRow(ctx, s.db, id)
	if err != nil {
		return TestResult{}, httpx.Internal("Não foi possível ler a integração.", err)
	}
	if !found {
		return TestResult{}, httpx.NotFound("Integração ausente do catálogo desta instalação.")
	}

	switch id {
	case IDPostgres:
		return s.persistTest(ctx, id, s.probePostgres(ctx))
	case IDRedis:
		if !s.cacheReady() {
			return TestResult{}, httpx.IntegrationUnconfigured(entry.Name)
		}
		return s.persistTest(ctx, id, s.probeRedis(ctx))
	case IDWorker:
		return TestResult{}, httpx.IntegrationUnconfigured(entry.Name)
	}

	credentials, err := s.ProductCredentials(ctx, id)
	if err != nil {
		return TestResult{}, err
	}
	if !credentials.Configured {
		return TestResult{}, httpx.IntegrationUnconfigured(entry.Name)
	}
	return s.persistTest(ctx, id, s.probeProduct(ctx, credentials))
}

func (s *Service) ProductCredentials(ctx context.Context, id string) (ProductCredentials, error) {
	entry, ok := entryOf(id)
	if !ok || entry.Kind != KindProduct {
		return ProductCredentials{}, httpx.NotFound("Produto desconhecido.")
	}
	current, found, err := loadRow(ctx, s.db, id)
	if err != nil {
		return ProductCredentials{}, httpx.Internal("Não foi possível ler as credenciais da integração.", err)
	}
	out := ProductCredentials{ID: entry.ID, Name: entry.Name}
	if !found {
		return out, nil
	}
	out.LastSyncAt = current.LastSyncAt
	out.Version = current.Version
	if current.BaseURL != nil {
		out.BaseURL = *current.BaseURL
	}
	if !current.Configured || out.BaseURL == "" {
		return out, nil
	}
	if s.cipher == nil {
		return out, nil
	}
	payload, hasSecret, err := loadSecret(ctx, s.db, id, KeyAPIToken)
	if err != nil {
		return ProductCredentials{}, httpx.Internal("Não foi possível ler o segredo da integração.", err)
	}
	if !hasSecret {
		return out, nil
	}
	token, err := s.cipher.Open(id, KeyAPIToken, payload)
	if err != nil {
		return ProductCredentials{}, httpx.Internal("Segredo da integração não pôde ser decifrado.", err)
	}
	out.Token = token
	out.Configured = true
	return out, nil
}

type change struct {
	spec  SettingSpec
	value *string
}

func parsePatch(entry CatalogEntry, patch map[string]json.RawMessage) ([]change, []httpx.ErrorDetail) {
	var (
		changes []change
		details []httpx.ErrorDetail
	)
	keys := make([]string, 0, len(patch))
	for key := range patch {
		keys = append(keys, key)
	}
	sort.Strings(keys)

	for _, key := range keys {
		spec, ok := entry.spec(key)
		if !ok {
			details = append(details, httpx.ErrorDetail{
				Field:   "settings." + key,
				Message: "Chave desconhecida para esta integração.",
			})
			continue
		}
		if spec.Storage == storeEnvironment {
			details = append(details, httpx.ErrorDetail{
				Field:   "settings." + key,
				Message: "Esta chave é definida por variável de ambiente e não é editável por esta API.",
			})
			continue
		}
		value, detail := decodeValue(spec, patch[key])
		if detail != nil {
			details = append(details, *detail)
			continue
		}
		changes = append(changes, change{spec: spec, value: value})
	}
	return changes, details
}

func decodeValue(spec SettingSpec, raw json.RawMessage) (*string, *httpx.ErrorDetail) {
	field := "settings." + spec.Key
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		if spec.Required {
			return nil, &httpx.ErrorDetail{Field: field, Message: "Esta chave é obrigatória e não pode ser removida."}
		}
		return nil, nil
	}

	switch spec.Kind {
	case SettingBoolean:
		var value bool
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, &httpx.ErrorDetail{Field: field, Message: "Informe verdadeiro ou falso."}
		}
		encoded := "false"
		if value {
			encoded = "true"
		}
		return &encoded, nil
	case SettingNumber:
		var value float64
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, &httpx.ErrorDetail{Field: field, Message: "Informe um número."}
		}
		encoded := strings.TrimRight(strings.TrimRight(fmt.Sprintf("%f", value), "0"), ".")
		return &encoded, nil
	}

	var value string
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil, &httpx.ErrorDetail{Field: field, Message: "Informe um texto."}
	}
	value = strings.TrimSpace(value)
	if value == "" {
		return nil, &httpx.ErrorDetail{Field: field, Message: "Texto vazio não é um valor válido; envie null para remover."}
	}
	if len(value) > maxSecretLength {
		return nil, &httpx.ErrorDetail{Field: field, Message: "Valor excede o tamanho máximo aceito."}
	}
	if spec.Kind == SettingURL {
		parsed, err := url.Parse(value)
		if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			return nil, &httpx.ErrorDetail{Field: field, Message: "Informe um endereço http ou https completo."}
		}
		value = strings.TrimRight(value, "/")
	}
	return &value, nil
}

func derivedConfigured(entry CatalogEntry, current row, keys map[string]struct{}, hasPool, hasCache bool) bool {
	switch entry.ID {
	case IDPostgres:
		return hasPool
	case IDRedis:
		return hasCache
	case IDWorker:
		return current.Configured
	}
	for _, spec := range entry.Settings {
		if !spec.Required {
			continue
		}
		if !presentSetting(spec, current, keys, hasPool, hasCache) {
			return false
		}
	}
	return true
}

func presentSetting(spec SettingSpec, current row, keys map[string]struct{}, hasPool, hasCache bool) bool {
	switch spec.Storage {
	case storeColumn:
		return current.BaseURL != nil && *current.BaseURL != ""
	case storeEnvironment:
		if spec.Key == KeyRedisURL {
			return hasCache
		}
		return hasPool
	}
	_, ok := keys[spec.Key]
	return ok
}

func snapshot(current row, keys map[string]struct{}) map[string]any {
	present := make([]string, 0, len(keys))
	for key := range keys {
		present = append(present, key)
	}
	sort.Strings(present)

	baseURL := ""
	if current.BaseURL != nil {
		baseURL = *current.BaseURL
	}
	return map[string]any{
		"configured":    current.Configured,
		"baseUrl":       baseURL,
		"secretKeysSet": present,
	}
}

func (s *Service) build(ctx context.Context, entry CatalogEntry, current row, keys map[string]struct{}) Integration {
	if keys == nil {
		keys = map[string]struct{}{}
	}
	configured := derivedConfigured(entry, current, keys, s.db != nil, s.cacheReady())

	out := Integration{
		ID:               entry.ID,
		Name:             entry.Name,
		Kind:             entry.Kind,
		State:            StateUnconfigured,
		Configured:       configured,
		BaseURL:          current.BaseURL,
		LastCheckedAt:    stamp(current.LastCheckedAt),
		LastSyncAt:       stamp(current.LastSyncAt),
		LatencyMs:        current.LastLatencyMs,
		Version:          current.Version,
		Checks:           []Check{},
		RequiredSettings: make([]Setting, 0, len(entry.Settings)),
	}

	for _, spec := range entry.Settings {
		out.RequiredSettings = append(out.RequiredSettings, Setting{
			Key:      spec.Key,
			Label:    spec.Label,
			Kind:     spec.Kind,
			Required: spec.Required,
			Present:  presentSetting(spec, current, keys, s.db != nil, s.cacheReady()),
			Hint:     text(spec.Hint),
		})
	}

	switch entry.ID {
	case IDPostgres:
		probe := s.probePostgres(ctx)
		applyProbe(&out, probe)
	case IDRedis:
		if !s.cacheReady() {
			out.State = StateUnconfigured
			out.Checks = append(out.Checks, Check{
				Name:   "Conexão",
				State:  StateUnconfigured,
				Detail: text("REDIS_URL ausente: o cache está desligado nesta instalação."),
			})
			break
		}
		applyProbe(&out, s.probeRedis(ctx))
	case IDWorker:
		out.State = storedState(current, configured)
		out.Checks = append(out.Checks, Check{
			Name:   "Processo registrado",
			State:  out.State,
			Detail: text("Nenhum worker registrou presença nesta instalação."),
		})
	default:
		out.State = storedState(current, configured)
		missing := missingKeys(entry, current, keys, s.db != nil, s.cacheReady())
		credentials := Check{Name: "Credenciais", State: StateOnline, Detail: nil}
		if len(missing) > 0 {
			credentials.State = StateUnconfigured
			credentials.Detail = text("Faltam ajustes obrigatórios: " + strings.Join(missing, ", ") + ".")
		}
		out.Checks = append(out.Checks, credentials)
		if current.LastState != nil && current.LastCheckedAt != nil {
			out.Checks = append(out.Checks, Check{
				Name:      "Última verificação",
				State:     *current.LastState,
				Detail:    text("Registrada em " + current.LastCheckedAt.UTC().Format(time.RFC3339)),
				LatencyMs: current.LastLatencyMs,
			})
		}
	}

	return out
}

func missingKeys(entry CatalogEntry, current row, keys map[string]struct{}, hasPool, hasCache bool) []string {
	var out []string
	for _, spec := range entry.Settings {
		if !spec.Required {
			continue
		}
		if !presentSetting(spec, current, keys, hasPool, hasCache) {
			out = append(out, spec.Label)
		}
	}
	return out
}

func storedState(current row, configured bool) string {
	if !configured {
		return StateUnconfigured
	}
	if current.LastState == nil {
		return StateChecking
	}
	return *current.LastState
}

type probe struct {
	State     string
	LatencyMs *int
	Version   *string
	Check     Check
	Message   string
	CheckedAt time.Time
}

func applyProbe(target *Integration, result probe) {
	target.State = result.State
	target.LatencyMs = result.LatencyMs
	if result.Version != nil {
		target.Version = result.Version
	}
	checkedAt := result.CheckedAt.UTC().Format(time.RFC3339Nano)
	target.LastCheckedAt = &checkedAt
	target.Checks = append(target.Checks, result.Check)
}

func (s *Service) probePostgres(ctx context.Context) probe {
	started := time.Now()
	attempt, cancel := context.WithTimeout(ctx, ProbeTimeout)
	defer cancel()

	var version string
	err := s.db.QueryRow(attempt, `select current_setting('server_version')`).Scan(&version)
	elapsed := int(time.Since(started).Milliseconds())
	if err != nil {
		return probe{
			State:     StateOffline,
			LatencyMs: number(elapsed),
			CheckedAt: time.Now(),
			Message:   "O PostgreSQL não respondeu ao ping.",
			Check: Check{
				Name:      "Ping",
				State:     StateOffline,
				Detail:    text(err.Error()),
				LatencyMs: number(elapsed),
			},
		}
	}
	return probe{
		State:     StateOnline,
		LatencyMs: number(elapsed),
		Version:   text(version),
		CheckedAt: time.Now(),
		Message:   "O PostgreSQL respondeu ao ping.",
		Check: Check{
			Name:      "Ping",
			State:     StateOnline,
			Detail:    text("Versão " + version),
			LatencyMs: number(elapsed),
		},
	}
}

func (s *Service) probeRedis(ctx context.Context) probe {
	started := time.Now()
	attempt, cancel := context.WithTimeout(ctx, ProbeTimeout)
	defer cancel()

	err := s.cache.Ping(attempt)
	elapsed := int(time.Since(started).Milliseconds())
	if err != nil {
		return probe{
			State:     StateOffline,
			LatencyMs: number(elapsed),
			CheckedAt: time.Now(),
			Message:   "O Redis não respondeu ao ping.",
			Check: Check{
				Name:      "Ping",
				State:     StateOffline,
				Detail:    text(err.Error()),
				LatencyMs: number(elapsed),
			},
		}
	}
	return probe{
		State:     StateOnline,
		LatencyMs: number(elapsed),
		CheckedAt: time.Now(),
		Message:   "O Redis respondeu ao ping.",
		Check: Check{
			Name:      "Ping",
			State:     StateOnline,
			LatencyMs: number(elapsed),
		},
	}
}

func (s *Service) probeProduct(ctx context.Context, credentials ProductCredentials) probe {
	started := time.Now()
	attempt, cancel := context.WithTimeout(ctx, ProbeTimeout)
	defer cancel()

	request, err := http.NewRequestWithContext(attempt, http.MethodGet, credentials.BaseURL, nil)
	if err != nil {
		elapsed := int(time.Since(started).Milliseconds())
		return probe{
			State:     StateOffline,
			LatencyMs: number(elapsed),
			CheckedAt: time.Now(),
			Message:   "O endereço configurado não produziu uma requisição válida.",
			Check: Check{
				Name:      "Handshake",
				State:     StateOffline,
				Detail:    text(err.Error()),
				LatencyMs: number(elapsed),
			},
		}
	}
	request.Header.Set("Authorization", "Bearer "+credentials.Token)
	request.Header.Set("Accept", "application/json")

	response, err := s.client.Do(request)
	elapsed := int(time.Since(started).Milliseconds())
	if err != nil {
		return probe{
			State:     StateOffline,
			LatencyMs: number(elapsed),
			CheckedAt: time.Now(),
			Message:   credentials.Name + " não respondeu ao endereço configurado.",
			Check: Check{
				Name:      "Handshake",
				State:     StateOffline,
				Detail:    text(err.Error()),
				LatencyMs: number(elapsed),
			},
		}
	}
	defer func() { _ = response.Body.Close() }()

	state := StateOnline
	if response.StatusCode >= 500 {
		state = StateOffline
	} else if response.StatusCode >= 400 {
		state = StateDegraded
	}
	return probe{
		State:     state,
		LatencyMs: number(elapsed),
		Version:   text(response.Header.Get("X-Api-Version")),
		CheckedAt: time.Now(),
		Message:   credentials.Name + " respondeu com HTTP " + response.Status + ".",
		Check: Check{
			Name:      "Handshake",
			State:     state,
			Detail:    text("HTTP " + response.Status),
			LatencyMs: number(elapsed),
		},
	}
}

func (s *Service) persistTest(ctx context.Context, id string, result probe) (TestResult, error) {
	checkedAt := result.CheckedAt
	if checkedAt.IsZero() {
		checkedAt = time.Now()
	}
	if err := writeProbe(ctx, s.db, id, result.State, result.LatencyMs, result.Version, checkedAt); err != nil {
		return TestResult{}, httpx.Internal("Não foi possível registrar o resultado da verificação.", err)
	}
	return TestResult{
		OK:        result.State == StateOnline,
		CheckedAt: checkedAt.UTC().Format(time.RFC3339Nano),
		LatencyMs: result.LatencyMs,
		Checks:    []Check{result.Check},
		Message:   text(result.Message),
	}, nil
}

func auditCorrelationID(raw string) string {
	if _, err := uuid.Parse(raw); err != nil {
		return ""
	}
	return raw
}
