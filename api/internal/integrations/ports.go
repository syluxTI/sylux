package integrations

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type DB interface {
	Begin(ctx context.Context) (pgx.Tx, error)
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type ActorResolver func(c *gin.Context) string

const DefaultActor = "admin"

func resolveActor(resolver ActorResolver, c *gin.Context) string {
	if resolver == nil {
		return DefaultActor
	}
	actor := resolver(c)
	if actor == "" {
		return DefaultActor
	}
	return actor
}
