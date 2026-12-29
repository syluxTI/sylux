package audit

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

type DB interface {
	Begin(ctx context.Context) (pgx.Tx, error)
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type Entry struct {
	Product        string
	EventType      string
	EntityID       string
	EntityType     string
	Actor          string
	Result         Result
	CorrelationID  string
	Before         any
	After          any
	Metadata       map[string]any
	IdempotencyKey string
}

type Recorder interface {
	Record(ctx context.Context, tx pgx.Tx, entry Entry) (Event, error)
	RecordAtomic(ctx context.Context, entry Entry) (Event, error)
}

const eventColumns = `id, product, event_type, entity_id, entity_type, actor, occurred_at, correlation_id, result, metadata`

const insertEventSQL = `
INSERT INTO audit_events (
    product, event_type, entity_id, entity_type, actor, correlation_id, result, metadata, before_state, after_state, idempotency_key
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11)
ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
RETURNING ` + eventColumns

const selectEventByIdempotencyKeySQL = `
SELECT ` + eventColumns + `
FROM audit_events
WHERE idempotency_key = $1`

const insertOutboxSQL = `
INSERT INTO audit_outbox (event_id, product, event_type, payload, status, next_attempt_at)
VALUES ($1, $2, $3, $4::jsonb, 'pending', now())`

type recorder struct {
	db DB
}

func NewRecorder(db DB) Recorder {
	return &recorder{db: db}
}

func (r *recorder) Record(ctx context.Context, tx pgx.Tx, entry Entry) (Event, error) {
	if tx == nil {
		return Event{}, httpx.Internal("Registro de auditoria exige uma transação ativa.", errors.New("audit: nil transaction"))
	}
	normalized, err := normalizeEntry(entry)
	if err != nil {
		return Event{}, err
	}

	metadata, err := encodeObject(normalized.Metadata)
	if err != nil {
		return Event{}, httpx.Internal("Metadados de auditoria inválidos.", err)
	}
	before, err := encodeNullableState(normalized.Before)
	if err != nil {
		return Event{}, httpx.Internal("Estado anterior de auditoria inválido.", err)
	}
	after, err := encodeNullableState(normalized.After)
	if err != nil {
		return Event{}, httpx.Internal("Estado posterior de auditoria inválido.", err)
	}

	var key *string
	if normalized.IdempotencyKey != "" {
		value := normalized.IdempotencyKey
		key = &value
	}

	row := tx.QueryRow(ctx, insertEventSQL,
		normalized.Product,
		normalized.EventType,
		normalized.EntityID,
		normalized.EntityType,
		normalized.Actor,
		normalized.CorrelationID,
		string(normalized.Result),
		metadata,
		before,
		after,
		key,
	)

	event, err := scanEvent(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) && key != nil {
			existing, lookupErr := scanEvent(tx.QueryRow(ctx, selectEventByIdempotencyKeySQL, *key))
			if lookupErr != nil {
				return Event{}, httpx.Internal("Falha ao recuperar evento de auditoria idempotente.", lookupErr)
			}
			return existing, nil
		}
		return Event{}, httpx.Internal("Falha ao persistir evento de auditoria.", err)
	}

	payload, err := json.Marshal(event)
	if err != nil {
		return Event{}, httpx.Internal("Falha ao serializar evento de auditoria.", err)
	}

	if _, err := tx.Exec(ctx, insertOutboxSQL, event.ID, string(event.Product), event.EventType, string(payload)); err != nil {
		return Event{}, httpx.Internal("Falha ao enfileirar evento de auditoria no outbox.", err)
	}

	return event, nil
}

func (r *recorder) RecordAtomic(ctx context.Context, entry Entry) (Event, error) {
	if r.db == nil {
		return Event{}, httpx.Internal("Auditoria sem conexão de banco configurada.", errors.New("audit: nil database"))
	}
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return Event{}, httpx.Internal("Falha ao abrir transação de auditoria.", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	event, err := r.Record(ctx, tx, entry)
	if err != nil {
		return Event{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Event{}, httpx.Internal("Falha ao confirmar transação de auditoria.", err)
	}
	return event, nil
}

func normalizeEntry(entry Entry) (Entry, error) {
	normalized := entry
	normalized.Product = strings.TrimSpace(entry.Product)
	normalized.EventType = strings.TrimSpace(entry.EventType)
	normalized.EntityID = strings.TrimSpace(entry.EntityID)
	normalized.EntityType = strings.TrimSpace(entry.EntityType)
	normalized.Actor = strings.TrimSpace(entry.Actor)
	normalized.CorrelationID = strings.TrimSpace(entry.CorrelationID)
	normalized.IdempotencyKey = strings.TrimSpace(entry.IdempotencyKey)

	details := make([]httpx.ErrorDetail, 0, 7)
	if !ValidProduct(Product(normalized.Product)) {
		details = append(details, httpx.ErrorDetail{Field: "product", Message: "Produto de auditoria desconhecido."})
	}
	if normalized.EventType == "" {
		details = append(details, httpx.ErrorDetail{Field: "eventType", Message: "Tipo de evento é obrigatório."})
	}
	if normalized.EntityID == "" {
		details = append(details, httpx.ErrorDetail{Field: "entityId", Message: "Identificador da entidade é obrigatório."})
	}
	if normalized.EntityType == "" {
		details = append(details, httpx.ErrorDetail{Field: "entityType", Message: "Tipo da entidade é obrigatório."})
	}
	if normalized.Actor == "" {
		details = append(details, httpx.ErrorDetail{Field: "actor", Message: "Responsável é obrigatório."})
	}
	if !ValidResult(normalized.Result) {
		details = append(details, httpx.ErrorDetail{Field: "result", Message: "Resultado de auditoria desconhecido."})
	}
	if normalized.CorrelationID == "" {
		normalized.CorrelationID = uuid.NewString()
	} else if _, err := uuid.Parse(normalized.CorrelationID); err != nil {
		details = append(details, httpx.ErrorDetail{Field: "correlationId", Message: "Correlation ID deve ser um UUID."})
	}
	if len(details) > 0 {
		return Entry{}, httpx.Validation("Evento de auditoria inválido.", details...)
	}
	if normalized.Metadata == nil {
		normalized.Metadata = map[string]any{}
	}
	return normalized, nil
}

func encodeObject(value map[string]any) (string, error) {
	if value == nil {
		return "{}", nil
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func encodeNullableState(value any) (*string, error) {
	if value == nil {
		return nil, nil
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	text := string(raw)
	if text == "null" {
		return nil, nil
	}
	return &text, nil
}

func scanEvent(row pgx.Row) (Event, error) {
	var (
		event    Event
		product  string
		result   string
		metadata []byte
	)
	if err := row.Scan(
		&event.ID,
		&product,
		&event.EventType,
		&event.EntityID,
		&event.EntityType,
		&event.Actor,
		&event.OccurredAt,
		&event.CorrelationID,
		&result,
		&metadata,
	); err != nil {
		return Event{}, err
	}
	event.Product = Product(product)
	event.Result = Result(result)
	event.Metadata = decodeObject(metadata)
	return event, nil
}

func decodeObject(raw []byte) map[string]any {
	if len(raw) == 0 {
		return map[string]any{}
	}
	parsed := map[string]any{}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return map[string]any{}
	}
	return parsed
}

func decodeNullableObject(raw []byte) map[string]any {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	parsed := map[string]any{}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil
	}
	return parsed
}
