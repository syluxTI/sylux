package integrations

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

type row struct {
	ID            string
	Kind          string
	DisplayName   string
	BaseURL       *string
	Configured    bool
	LastCheckedAt *time.Time
	LastSyncAt    *time.Time
	LastState     *string
	LastLatencyMs *int
	Version       *string
}

func loadRows(ctx context.Context, db DB) (map[string]row, error) {
	rows, err := db.Query(
		ctx,
		`select id, kind, display_name, base_url, configured,
		        last_checked_at, last_sync_at, last_state, last_latency_ms, version
		   from integrations`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[string]row, len(catalog))
	for rows.Next() {
		var current row
		if err := rows.Scan(
			&current.ID,
			&current.Kind,
			&current.DisplayName,
			&current.BaseURL,
			&current.Configured,
			&current.LastCheckedAt,
			&current.LastSyncAt,
			&current.LastState,
			&current.LastLatencyMs,
			&current.Version,
		); err != nil {
			return nil, err
		}
		out[current.ID] = current
	}
	return out, rows.Err()
}

func loadRow(ctx context.Context, db DB, id string) (row, bool, error) {
	var current row
	err := db.QueryRow(
		ctx,
		`select id, kind, display_name, base_url, configured,
		        last_checked_at, last_sync_at, last_state, last_latency_ms, version
		   from integrations
		  where id = $1`,
		id,
	).Scan(
		&current.ID,
		&current.Kind,
		&current.DisplayName,
		&current.BaseURL,
		&current.Configured,
		&current.LastCheckedAt,
		&current.LastSyncAt,
		&current.LastState,
		&current.LastLatencyMs,
		&current.Version,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return row{}, false, nil
	}
	if err != nil {
		return row{}, false, err
	}
	return current, true, nil
}

func loadSecretKeys(ctx context.Context, db DB) (map[string]map[string]struct{}, error) {
	rows, err := db.Query(ctx, `select integration_id, key from integration_secrets`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[string]map[string]struct{}{}
	for rows.Next() {
		var integrationID, key string
		if err := rows.Scan(&integrationID, &key); err != nil {
			return nil, err
		}
		if _, ok := out[integrationID]; !ok {
			out[integrationID] = map[string]struct{}{}
		}
		out[integrationID][key] = struct{}{}
	}
	return out, rows.Err()
}

func loadSecretKeysFor(ctx context.Context, db DB, id string) (map[string]struct{}, error) {
	rows, err := db.Query(ctx, `select key from integration_secrets where integration_id = $1`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[string]struct{}{}
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		out[key] = struct{}{}
	}
	return out, rows.Err()
}

func loadSecret(ctx context.Context, db DB, id, key string) ([]byte, bool, error) {
	var payload []byte
	err := db.QueryRow(
		ctx,
		`select value_encrypted from integration_secrets where integration_id = $1 and key = $2`,
		id,
		key,
	).Scan(&payload)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return payload, true, nil
}

func lockRow(ctx context.Context, tx pgx.Tx, id string) (row, bool, error) {
	var current row
	err := tx.QueryRow(
		ctx,
		`select id, kind, display_name, base_url, configured,
		        last_checked_at, last_sync_at, last_state, last_latency_ms, version
		   from integrations
		  where id = $1
		    for update`,
		id,
	).Scan(
		&current.ID,
		&current.Kind,
		&current.DisplayName,
		&current.BaseURL,
		&current.Configured,
		&current.LastCheckedAt,
		&current.LastSyncAt,
		&current.LastState,
		&current.LastLatencyMs,
		&current.Version,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return row{}, false, nil
	}
	if err != nil {
		return row{}, false, err
	}
	return current, true, nil
}

func lockSecretKeys(ctx context.Context, tx pgx.Tx, id string) (map[string]struct{}, error) {
	rows, err := tx.Query(ctx, `select key from integration_secrets where integration_id = $1`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[string]struct{}{}
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		out[key] = struct{}{}
	}
	return out, rows.Err()
}

func writeSecret(ctx context.Context, tx pgx.Tx, id, key string, payload []byte) error {
	_, err := tx.Exec(
		ctx,
		`insert into integration_secrets (integration_id, key, value_encrypted, updated_at)
		 values ($1, $2, $3, now())
		 on conflict (integration_id, key)
		 do update set value_encrypted = excluded.value_encrypted, updated_at = now()`,
		id,
		key,
		payload,
	)
	return err
}

func removeSecret(ctx context.Context, tx pgx.Tx, id, key string) error {
	_, err := tx.Exec(
		ctx,
		`delete from integration_secrets where integration_id = $1 and key = $2`,
		id,
		key,
	)
	return err
}

func writeBaseURL(ctx context.Context, tx pgx.Tx, id string, value *string) error {
	_, err := tx.Exec(
		ctx,
		`update integrations set base_url = $2, updated_at = now() where id = $1`,
		id,
		value,
	)
	return err
}

func writeConfigured(ctx context.Context, tx pgx.Tx, id string, configured bool) error {
	_, err := tx.Exec(
		ctx,
		`update integrations
		    set configured = $2,
		        last_state = case when $2 then last_state else 'unconfigured' end,
		        updated_at = now()
		  where id = $1`,
		id,
		configured,
	)
	return err
}

func writeProbe(
	ctx context.Context,
	db DB,
	id string,
	state string,
	latencyMs *int,
	version *string,
	checkedAt time.Time,
) error {
	_, err := db.Exec(
		ctx,
		`update integrations
		    set last_state = $2,
		        last_latency_ms = $3,
		        version = coalesce($4, version),
		        last_checked_at = $5,
		        updated_at = now()
		  where id = $1`,
		id,
		state,
		latencyMs,
		version,
		checkedAt,
	)
	return err
}
