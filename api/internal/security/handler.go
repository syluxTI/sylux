package security

import (
	"errors"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/syluxTI/sylux-api/internal/auth"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

func (m *Module) listSessions(c *gin.Context) {
	current, ok := auth.MustSessionFrom(c)
	if !ok {
		return
	}

	sessions, err := m.sessions.ListActive(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.Internal("Não foi possível listar as sessões ativas.", err))
		return
	}

	items := make([]AdminSessionInfo, 0, len(sessions))
	for _, session := range sessions {
		items = append(items, AdminSessionInfo{
			ID:         session.ID.String(),
			Current:    session.ID == current.ID,
			CreatedAt:  session.CreatedAt.Format(time.RFC3339),
			LastSeenAt: session.LastSeenAt.Format(time.RFC3339),
			ExpiresAt:  session.ExpiresAt.Format(time.RFC3339),
			IP:         session.IP,
			UserAgent:  session.UserAgent,
			Location:   nil,
		})
	}
	httpx.OK(c, items)
}

func (m *Module) revokeSession(c *gin.Context) {
	current, ok := auth.MustSessionFrom(c)
	if !ok {
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		httpx.Fail(c, httpx.Validation("Identificador de sessão inválido.", httpx.ErrorDetail{
			Field:   "id",
			Message: "Informe um identificador de sessão no formato uuid.",
		}))
		return
	}

	if id == current.ID {
		httpx.Fail(c, httpx.Conflict(
			"A sessão corrente não pode ser revogada por aqui. Encerre-a saindo da plataforma.",
		))
		return
	}

	target, err := m.sessions.Get(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, auth.ErrSessionNotFound) {
			httpx.Fail(c, httpx.NotFound("Sessão não encontrada."))
			return
		}
		httpx.Fail(c, httpx.Internal("Não foi possível localizar a sessão.", err))
		return
	}

	if err := m.service.RevokeByID(c.Request.Context(), target, auth.MetaFrom(c)); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.NoContent(c)
}

func (m *Module) listAuthEvents(c *gin.Context) {
	page := httpx.ReadPageQuery(c)

	var kind *string
	if raw := httpx.QueryTrimmed(c, "kind"); raw != "" {
		parsed, valid := auth.ParseEventKind(raw)
		if !valid {
			httpx.Fail(c, httpx.Validation("Tipo de evento desconhecido.", httpx.ErrorDetail{
				Field:   "kind",
				Message: "Valores aceitos: login, logout, failure, lockout, revocation, rotation.",
			}))
			return
		}
		value := string(parsed)
		kind = &value
	}

	var from *time.Time
	if parsed, ok := httpx.QueryTime(c, "from"); ok {
		from = &parsed
	} else if httpx.QueryTrimmed(c, "from") != "" {
		httpx.Fail(c, httpx.Validation("Data inicial inválida.", httpx.ErrorDetail{
			Field:   "from",
			Message: "Use o formato RFC3339 ou AAAA-MM-DD.",
		}))
		return
	}

	var to *time.Time
	if parsed, ok := httpx.QueryTime(c, "to"); ok {
		to = &parsed
	} else if httpx.QueryTrimmed(c, "to") != "" {
		httpx.Fail(c, httpx.Validation("Data final inválida.", httpx.ErrorDetail{
			Field:   "to",
			Message: "Use o formato RFC3339 ou AAAA-MM-DD.",
		}))
		return
	}

	if from != nil && to != nil && to.Before(*from) {
		httpx.Fail(c, httpx.Validation("Intervalo de datas invertido.", httpx.ErrorDetail{
			Field:   "to",
			Message: "A data final deve ser igual ou posterior à data inicial.",
		}))
		return
	}

	ctx := c.Request.Context()

	const countQuery = `select count(*) from auth_events
where ($1::text is null or kind = $1::text)
  and ($2::timestamptz is null or occurred_at >= $2::timestamptz)
  and ($3::timestamptz is null or occurred_at <= $3::timestamptz)`

	var total int
	if err := m.pool.QueryRow(ctx, countQuery, kind, from, to).Scan(&total); err != nil {
		httpx.Fail(c, httpx.Internal("Não foi possível contar os eventos de autenticação.", err))
		return
	}

	if total == 0 {
		httpx.OK(c, httpx.EmptyPage[AuthEvent](page.Page, page.PageSize))
		return
	}

	const listQuery = `select id, kind, occurred_at, host(ip), user_agent, reason, correlation_id
from auth_events
where ($1::text is null or kind = $1::text)
  and ($2::timestamptz is null or occurred_at >= $2::timestamptz)
  and ($3::timestamptz is null or occurred_at <= $3::timestamptz)
order by occurred_at desc, id desc
limit $4 offset $5`

	rows, err := m.pool.Query(ctx, listQuery, kind, from, to, page.PageSize, page.Offset())
	if err != nil {
		httpx.Fail(c, httpx.Internal("Não foi possível listar os eventos de autenticação.", err))
		return
	}
	defer rows.Close()

	items := make([]AuthEvent, 0, page.PageSize)
	for rows.Next() {
		var (
			id         uuid.UUID
			kindValue  string
			occurredAt time.Time
			ip         *string
			userAgent  *string
			reason     *string
			correlated *uuid.UUID
		)
		if err := rows.Scan(&id, &kindValue, &occurredAt, &ip, &userAgent, &reason, &correlated); err != nil {
			httpx.Fail(c, httpx.Internal("Não foi possível ler os eventos de autenticação.", err))
			return
		}
		var correlationID *string
		if correlated != nil {
			value := correlated.String()
			correlationID = &value
		}
		items = append(items, AuthEvent{
			ID:            id.String(),
			Kind:          kindValue,
			OccurredAt:    occurredAt.UTC().Format(time.RFC3339),
			IP:            ip,
			UserAgent:     userAgent,
			Reason:        reason,
			CorrelationID: correlationID,
		})
	}
	if err := rows.Err(); err != nil {
		httpx.Fail(c, httpx.Internal("Não foi possível ler os eventos de autenticação.", err))
		return
	}

	httpx.OK(c, httpx.NewPage(items, page.Page, page.PageSize, total))
}

func (m *Module) listRateLimits(c *gin.Context) {
	rules := make([]RateLimitRule, 0)
	if m.limits != nil {
		for _, state := range m.limits.Snapshot() {
			if state.Route == "" {
				continue
			}
			var resetsAt *string
			if state.ResetsAt != nil {
				value := state.ResetsAt.UTC().Format(time.RFC3339)
				resetsAt = &value
			}
			rules = append(rules, RateLimitRule{
				Route:         state.Route,
				WindowSeconds: state.WindowSeconds,
				Limit:         state.Limit,
				Used:          state.Used,
				Blocked:       state.Blocked,
				ResetsAt:      resetsAt,
			})
		}
	}
	httpx.OK(c, rules)
}
