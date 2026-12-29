package audit

import (
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

type Handler struct {
	repo *Repository
}

func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo}
}

func (h *Handler) ListEvents(c *gin.Context) {
	query := httpx.ReadPageQuery(c)
	filter, err := readEventFilter(c)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	page, err := h.repo.ListEvents(c.Request.Context(), filter, query)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, page)
}

func (h *Handler) Event(c *gin.Context) {
	id := c.Param("id")
	if _, parseErr := uuid.Parse(id); parseErr != nil {
		httpx.Fail(c, httpx.NotFound("Evento de auditoria não encontrado."))
		return
	}
	detail, err := h.repo.Event(c.Request.Context(), id)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, detail)
}

func (h *Handler) ListOutbox(c *gin.Context) {
	query := httpx.ReadPageQuery(c)
	var status OutboxStatus
	if raw := httpx.QueryTrimmed(c, "status"); raw != "" {
		parsed, ok := ParseOutboxStatus(raw)
		if !ok {
			httpx.Fail(c, httpx.Validation("Filtro de outbox inválido.", httpx.ErrorDetail{
				Field:   "status",
				Message: "Situação de outbox desconhecida.",
			}))
			return
		}
		status = parsed
	}
	page, err := h.repo.ListOutbox(c.Request.Context(), status, query)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, page)
}

func readEventFilter(c *gin.Context) (EventFilter, error) {
	filter := EventFilter{
		EventType: httpx.QueryTrimmed(c, "eventType"),
		Actor:     httpx.QueryTrimmed(c, "actor"),
		EntityID:  httpx.QueryTrimmed(c, "entityId"),
	}
	details := make([]httpx.ErrorDetail, 0, 5)

	if raw := httpx.QueryTrimmed(c, "product"); raw != "" {
		parsed, ok := ParseProduct(raw)
		if !ok {
			details = append(details, httpx.ErrorDetail{Field: "product", Message: "Produto desconhecido."})
		}
		filter.Product = parsed
	}
	if raw := httpx.QueryTrimmed(c, "result"); raw != "" {
		parsed, ok := ParseResult(raw)
		if !ok {
			details = append(details, httpx.ErrorDetail{Field: "result", Message: "Resultado desconhecido."})
		}
		filter.Result = parsed
	}
	if raw := httpx.QueryTrimmed(c, "correlationId"); raw != "" {
		if _, err := uuid.Parse(raw); err != nil {
			details = append(details, httpx.ErrorDetail{Field: "correlationId", Message: "Correlation ID deve ser um UUID."})
		} else {
			filter.CorrelationID = raw
		}
	}
	if raw := httpx.QueryTrimmed(c, "from"); raw != "" {
		parsed, ok := httpx.QueryTime(c, "from")
		if !ok {
			details = append(details, httpx.ErrorDetail{Field: "from", Message: "Data inicial inválida."})
		}
		filter.From = parsed
	}
	if raw := httpx.QueryTrimmed(c, "to"); raw != "" {
		parsed, ok := httpx.QueryTime(c, "to")
		if !ok {
			details = append(details, httpx.ErrorDetail{Field: "to", Message: "Data final inválida."})
		}
		filter.To = parsed
	}
	if !filter.From.IsZero() && !filter.To.IsZero() && filter.To.Before(filter.From) {
		details = append(details, httpx.ErrorDetail{Field: "to", Message: "Data final deve ser posterior à inicial."})
	}
	if len(details) > 0 {
		return EventFilter{}, httpx.Validation("Filtros de auditoria inválidos.", details...)
	}
	return filter, nil
}
