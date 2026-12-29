package audit

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

type EventFilter struct {
	Product       Product
	EventType     string
	Actor         string
	EntityID      string
	CorrelationID string
	Result        Result
	From          time.Time
	To            time.Time
}

type Repository struct {
	db DB
}

func NewRepository(db DB) *Repository {
	return &Repository{db: db}
}

func (f EventFilter) clauses() ([]string, []any) {
	conditions := make([]string, 0, 8)
	args := make([]any, 0, 8)

	appendCondition := func(template string, value any) {
		args = append(args, value)
		conditions = append(conditions, fmt.Sprintf(template, len(args)))
	}

	if f.Product != "" {
		appendCondition("product = $%d", string(f.Product))
	}
	if f.EventType != "" {
		appendCondition("event_type = $%d", f.EventType)
	}
	if f.Actor != "" {
		appendCondition("actor = $%d", f.Actor)
	}
	if f.EntityID != "" {
		appendCondition("entity_id = $%d", f.EntityID)
	}
	if f.CorrelationID != "" {
		appendCondition("correlation_id = $%d", f.CorrelationID)
	}
	if f.Result != "" {
		appendCondition("result = $%d", string(f.Result))
	}
	if !f.From.IsZero() {
		appendCondition("occurred_at >= $%d", f.From)
	}
	if !f.To.IsZero() {
		appendCondition("occurred_at <= $%d", f.To)
	}
	return conditions, args
}

func whereClause(conditions []string) string {
	if len(conditions) == 0 {
		return ""
	}
	return " WHERE " + strings.Join(conditions, " AND ")
}

func (r *Repository) ListEvents(ctx context.Context, filter EventFilter, query httpx.PageQuery) (httpx.Page[Event], error) {
	conditions, args := filter.clauses()
	where := whereClause(conditions)

	var total int
	if err := r.db.QueryRow(ctx, "SELECT count(*) FROM audit_events"+where, args...).Scan(&total); err != nil {
		return httpx.Page[Event]{}, httpx.Internal("Falha ao contar eventos de auditoria.", err)
	}
	if total == 0 {
		return httpx.EmptyPage[Event](query.Page, query.PageSize), nil
	}

	pageArgs := append(append([]any{}, args...), query.PageSize, query.Offset())
	listSQL := "SELECT " + eventColumns + " FROM audit_events" + where +
		fmt.Sprintf(" ORDER BY occurred_at DESC, id DESC LIMIT $%d OFFSET $%d", len(pageArgs)-1, len(pageArgs))

	rows, err := r.db.Query(ctx, listSQL, pageArgs...)
	if err != nil {
		return httpx.Page[Event]{}, httpx.Internal("Falha ao consultar eventos de auditoria.", err)
	}
	defer rows.Close()

	items := make([]Event, 0, query.PageSize)
	for rows.Next() {
		event, scanErr := scanEvent(rows)
		if scanErr != nil {
			return httpx.Page[Event]{}, httpx.Internal("Falha ao ler evento de auditoria.", scanErr)
		}
		items = append(items, event)
	}
	if err := rows.Err(); err != nil {
		return httpx.Page[Event]{}, httpx.Internal("Falha ao percorrer eventos de auditoria.", err)
	}
	return httpx.NewPage(items, query.Page, query.PageSize, total), nil
}

const selectEventDetailSQL = `
SELECT ` + eventColumns + `, before_state, after_state
FROM audit_events
WHERE id = $1`

func (r *Repository) Event(ctx context.Context, id string) (EventDetail, error) {
	var (
		detail   EventDetail
		product  string
		result   string
		metadata []byte
		before   []byte
		after    []byte
	)
	err := r.db.QueryRow(ctx, selectEventDetailSQL, id).Scan(
		&detail.ID,
		&product,
		&detail.EventType,
		&detail.EntityID,
		&detail.EntityType,
		&detail.Actor,
		&detail.OccurredAt,
		&detail.CorrelationID,
		&result,
		&metadata,
		&before,
		&after,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return EventDetail{}, httpx.NotFound("Evento de auditoria não encontrado.")
		}
		return EventDetail{}, httpx.Internal("Falha ao consultar evento de auditoria.", err)
	}
	detail.Product = Product(product)
	detail.Result = Result(result)
	detail.Metadata = decodeObject(metadata)
	detail.Before = decodeNullableObject(before)
	detail.After = decodeNullableObject(after)
	return detail, nil
}

const outboxColumns = `id, event_id, COALESCE(product, ''), COALESCE(event_type, ''), status, attempts, created_at, last_attempt_at, last_error`

func (r *Repository) ListOutbox(ctx context.Context, status OutboxStatus, query httpx.PageQuery) (httpx.Page[OutboxEntry], error) {
	conditions := make([]string, 0, 1)
	args := make([]any, 0, 1)
	if status != "" {
		args = append(args, string(status))
		conditions = append(conditions, fmt.Sprintf("status = $%d", len(args)))
	}
	where := whereClause(conditions)

	var total int
	if err := r.db.QueryRow(ctx, "SELECT count(*) FROM audit_outbox"+where, args...).Scan(&total); err != nil {
		return httpx.Page[OutboxEntry]{}, httpx.Internal("Falha ao contar o outbox de auditoria.", err)
	}
	if total == 0 {
		return httpx.EmptyPage[OutboxEntry](query.Page, query.PageSize), nil
	}

	pageArgs := append(append([]any{}, args...), query.PageSize, query.Offset())
	listSQL := "SELECT " + outboxColumns + " FROM audit_outbox" + where +
		fmt.Sprintf(" ORDER BY created_at DESC, id DESC LIMIT $%d OFFSET $%d", len(pageArgs)-1, len(pageArgs))

	rows, err := r.db.Query(ctx, listSQL, pageArgs...)
	if err != nil {
		return httpx.Page[OutboxEntry]{}, httpx.Internal("Falha ao consultar o outbox de auditoria.", err)
	}
	defer rows.Close()

	items := make([]OutboxEntry, 0, query.PageSize)
	for rows.Next() {
		var (
			entry      OutboxEntry
			product    string
			rowStatus  string
			lastAt     *time.Time
			lastErrMsg *string
		)
		if scanErr := rows.Scan(
			&entry.ID,
			&entry.EventID,
			&product,
			&entry.EventType,
			&rowStatus,
			&entry.Attempts,
			&entry.CreatedAt,
			&lastAt,
			&lastErrMsg,
		); scanErr != nil {
			return httpx.Page[OutboxEntry]{}, httpx.Internal("Falha ao ler entrada do outbox de auditoria.", scanErr)
		}
		entry.Product = Product(product)
		entry.Status = OutboxStatus(rowStatus)
		entry.LastAttemptAt = lastAt
		entry.LastError = lastErrMsg
		items = append(items, entry)
	}
	if err := rows.Err(); err != nil {
		return httpx.Page[OutboxEntry]{}, httpx.Internal("Falha ao percorrer o outbox de auditoria.", err)
	}
	return httpx.NewPage(items, query.Page, query.PageSize, total), nil
}
