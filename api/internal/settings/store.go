package settings

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

type storedGroup struct {
	Value     json.RawMessage
	UpdatedAt time.Time
	UpdatedBy *string
}

func loadGroups(ctx context.Context, db DB) (map[string]storedGroup, error) {
	rows, err := db.Query(
		ctx,
		`select group_key, value, updated_at, updated_by from platform_settings`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[string]storedGroup, len(GroupKeys))
	for rows.Next() {
		var (
			key    string
			value  []byte
			moment time.Time
			author *string
		)
		if err := rows.Scan(&key, &value, &moment, &author); err != nil {
			return nil, err
		}
		out[key] = storedGroup{Value: json.RawMessage(value), UpdatedAt: moment, UpdatedBy: author}
	}
	return out, rows.Err()
}

func loadGroupForUpdate(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, bool, error) {
	var value []byte
	err := tx.QueryRow(
		ctx,
		`select value from platform_settings where group_key = $1 for update`,
		key,
	).Scan(&value)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return json.RawMessage(value), true, nil
}

func upsertGroup(ctx context.Context, tx pgx.Tx, key string, value []byte, author *string) error {
	_, err := tx.Exec(
		ctx,
		`insert into platform_settings (group_key, value, updated_at, updated_by)
		 values ($1, $2::jsonb, now(), $3)
		 on conflict (group_key)
		 do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
		key,
		string(value),
		author,
	)
	return err
}

func deleteGroup(ctx context.Context, tx pgx.Tx, key string) error {
	_, err := tx.Exec(ctx, `delete from platform_settings where group_key = $1`, key)
	return err
}
