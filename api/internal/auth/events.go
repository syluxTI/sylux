package auth

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
)

type EventKind string

const (
	EventLogin      EventKind = "login"
	EventLogout     EventKind = "logout"
	EventFailure    EventKind = "failure"
	EventLockout    EventKind = "lockout"
	EventRevocation EventKind = "revocation"
	EventRotation   EventKind = "rotation"
)

func EventKinds() []EventKind {
	return []EventKind{
		EventLogin,
		EventLogout,
		EventFailure,
		EventLockout,
		EventRevocation,
		EventRotation,
	}
}

func ParseEventKind(raw string) (EventKind, bool) {
	normalized := EventKind(strings.ToLower(strings.TrimSpace(raw)))
	for _, kind := range EventKinds() {
		if kind == normalized {
			return kind, true
		}
	}
	return "", false
}

const maxReasonLength = 240

type EventInput struct {
	Kind          EventKind
	OccurredAt    time.Time
	IP            string
	UserAgent     string
	Reason        string
	CorrelationID *uuid.UUID
	SessionID     *uuid.UUID
}

type EventRecorder struct {
	pool Querier
}

func NewEventRecorder(pool Querier) *EventRecorder {
	return &EventRecorder{pool: pool}
}

func (r *EventRecorder) Record(ctx context.Context, input EventInput) error {
	if _, ok := ParseEventKind(string(input.Kind)); !ok {
		return nil
	}
	occurred := input.OccurredAt
	if occurred.IsZero() {
		occurred = time.Now().UTC()
	}

	const statement = `insert into auth_events (id, kind, occurred_at, ip, user_agent, reason, correlation_id, session_id)
values ($1, $2, $3, cast(nullif($4, '') as inet), nullif($5, ''), nullif($6, ''), $7, $8)`

	_, err := r.pool.Exec(
		ctx,
		statement,
		uuid.New(),
		string(input.Kind),
		occurred.UTC(),
		input.IP,
		truncate(input.UserAgent, maxUserAgentLength),
		truncate(strings.TrimSpace(input.Reason), maxReasonLength),
		input.CorrelationID,
		input.SessionID,
	)
	return err
}

func (r *EventRecorder) RecordMeta(ctx context.Context, kind EventKind, meta RequestMeta, reason string, sessionID *uuid.UUID) error {
	return r.Record(ctx, EventInput{
		Kind:          kind,
		IP:            meta.IP,
		UserAgent:     meta.UserAgent,
		Reason:        reason,
		CorrelationID: meta.CorrelationID,
		SessionID:     sessionID,
	})
}

func (r *EventRecorder) LastRotationAt(ctx context.Context) (*time.Time, error) {
	const query = `select max(occurred_at) from auth_events where kind = $1`

	var rotated *time.Time
	if err := r.pool.QueryRow(ctx, query, string(EventRotation)).Scan(&rotated); err != nil {
		return nil, err
	}
	if rotated == nil {
		return nil, nil
	}
	value := rotated.UTC()
	return &value, nil
}
