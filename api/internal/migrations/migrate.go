package migrations

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/syluxTI/sylux-api/internal/db"
)

//go:embed *.sql
var files embed.FS

const advisoryLockKey int64 = 7319540021

const createControlTable = `
create table if not exists schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now(),
    checksum text not null
)`

type applied struct {
	version  string
	checksum string
}

func Run(ctx context.Context, pool *db.Pool) error {
	if pool == nil || pool.Pool == nil {
		return errors.New("migrations: pool do PostgreSQL não inicializado")
	}

	entries, err := list()
	if err != nil {
		return err
	}
	if len(entries) == 0 {
		return errors.New("migrations: nenhum arquivo .sql embarcado")
	}

	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("migrations: falha ao obter conexão: %w", err)
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, "select pg_advisory_lock($1)", advisoryLockKey); err != nil {
		return fmt.Errorf("migrations: falha ao obter o advisory lock: %w", err)
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		if _, err := conn.Exec(unlockCtx, "select pg_advisory_unlock($1)", advisoryLockKey); err != nil {
			slog.ErrorContext(ctx, "migrations_unlock_failed", slog.String("error", err.Error()))
		}
	}()

	if _, err := conn.Exec(ctx, createControlTable); err != nil {
		return fmt.Errorf("migrations: falha ao criar schema_migrations: %w", err)
	}

	known, err := loadApplied(ctx, conn.Conn())
	if err != nil {
		return err
	}

	for _, name := range entries {
		content, err := files.ReadFile(name)
		if err != nil {
			return fmt.Errorf("migrations: falha ao ler %s: %w", name, err)
		}
		version := strings.TrimSuffix(name, ".sql")
		sum := checksum(content)

		if previous, ok := known[version]; ok {
			if previous.checksum != sum {
				return fmt.Errorf(
					"migrations: a migração %s já aplicada mudou de conteúdo (checksum gravado %s, atual %s)",
					version, previous.checksum, sum,
				)
			}
			continue
		}

		if err := apply(ctx, conn.Conn(), version, sum, string(content)); err != nil {
			return err
		}
		slog.InfoContext(ctx, "migration_applied", slog.String("version", version), slog.String("checksum", sum))
	}

	return nil
}

func apply(ctx context.Context, conn *pgx.Conn, version, sum, statements string) error {
	tx, err := conn.Begin(ctx)
	if err != nil {
		return fmt.Errorf("migrations: falha ao abrir transação para %s: %w", version, err)
	}
	defer func() {
		rollbackCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		_ = tx.Rollback(rollbackCtx)
	}()

	reader := tx.Conn().PgConn().Exec(ctx, statements)
	if _, err := reader.ReadAll(); err != nil {
		return fmt.Errorf("migrations: falha ao aplicar %s: %w", version, err)
	}

	if _, err := tx.Exec(ctx,
		"insert into schema_migrations (version, checksum) values ($1, $2)",
		version, sum,
	); err != nil {
		return fmt.Errorf("migrations: falha ao registrar %s: %w", version, err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("migrations: falha ao confirmar %s: %w", version, err)
	}
	return nil
}

func loadApplied(ctx context.Context, conn *pgx.Conn) (map[string]applied, error) {
	rows, err := conn.Query(ctx, "select version, checksum from schema_migrations")
	if err != nil {
		return nil, fmt.Errorf("migrations: falha ao ler schema_migrations: %w", err)
	}
	defer rows.Close()

	out := make(map[string]applied)
	for rows.Next() {
		var row applied
		if err := rows.Scan(&row.version, &row.checksum); err != nil {
			return nil, fmt.Errorf("migrations: falha ao decodificar schema_migrations: %w", err)
		}
		out[row.version] = row
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("migrations: falha ao percorrer schema_migrations: %w", err)
	}
	return out, nil
}

func list() ([]string, error) {
	entries, err := fs.ReadDir(files, ".")
	if err != nil {
		return nil, fmt.Errorf("migrations: falha ao listar migrações embarcadas: %w", err)
	}
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".sql") {
			continue
		}
		names = append(names, entry.Name())
	}
	sort.Strings(names)
	return names, nil
}

func checksum(content []byte) string {
	normalized := strings.ReplaceAll(string(content), "\r\n", "\n")
	sum := sha256.Sum256([]byte(normalized))
	return hex.EncodeToString(sum[:])
}
