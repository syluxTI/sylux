package dashboard

import (
	"context"
	"time"
)

func countAuditEvents(ctx context.Context, db DB, since time.Time) (int64, int64, error) {
	var total, failures int64
	err := db.QueryRow(
		ctx,
		`select count(*), count(*) filter (where result = 'failure')
		   from audit_events
		  where occurred_at >= $1`,
		since,
	).Scan(&total, &failures)
	if err != nil {
		return 0, 0, err
	}
	return total, failures, nil
}

func countPendingOutbox(ctx context.Context, db DB) (int64, error) {
	var pending int64
	err := db.QueryRow(
		ctx,
		`select count(*) from audit_outbox where status in ('pending', 'processing')`,
	).Scan(&pending)
	if err != nil {
		return 0, err
	}
	return pending, nil
}

func countIntegrations(ctx context.Context, db DB) (int64, int64, error) {
	var connected, total int64
	err := db.QueryRow(
		ctx,
		`select count(*) filter (where configured and last_state = 'online'), count(*)
		   from integrations`,
	).Scan(&connected, &total)
	if err != nil {
		return 0, 0, err
	}
	return connected, total, nil
}

func averageProbeLatency(ctx context.Context, db DB, since time.Time) (*float64, error) {
	var average *float64
	err := db.QueryRow(
		ctx,
		`select avg(last_latency_ms)::float8
		   from integrations
		  where last_latency_ms is not null
		    and last_checked_at is not null
		    and last_checked_at >= $1`,
		since,
	).Scan(&average)
	if err != nil {
		return nil, err
	}
	return average, nil
}
