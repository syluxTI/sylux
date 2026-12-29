package integrations

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/audit"
	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

const maxBodyBytes = 1 << 18

type Module struct {
	service *Service
	session gin.HandlerFunc
	actor   ActorResolver
}

func New(
	db DB,
	store cache.Cache,
	secrets *Cipher,
	recorder audit.Recorder,
	client *http.Client,
	session gin.HandlerFunc,
	actor ActorResolver,
) *Module {
	return &Module{
		service: NewService(db, store, secrets, recorder, client),
		session: session,
		actor:   actor,
	}
}

func (m *Module) Service() *Service { return m.service }

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/integrations")
	if m.session != nil {
		group.Use(m.session)
	}
	group.GET("", m.list)
	group.GET("/:id", m.detail)
	group.PUT("/:id", m.update)
	group.POST("/:id/test", m.test)
}

func (m *Module) list(c *gin.Context) {
	items, err := m.service.List(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, items)
}

func (m *Module) detail(c *gin.Context) {
	item, err := m.service.Detail(c.Request.Context(), c.Param("id"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, item)
}

func (m *Module) update(c *gin.Context) {
	body, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, maxBodyBytes))
	if err != nil {
		httpx.Fail(c, httpx.Validation("Corpo da requisição excede o tamanho aceito ou não pôde ser lido."))
		return
	}

	var payload struct {
		Settings map[string]json.RawMessage `json:"settings"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		httpx.Fail(c, httpx.Validation("Corpo da requisição não é um objeto JSON válido."))
		return
	}
	if payload.Settings == nil {
		httpx.Fail(c, httpx.Validation(
			"Envie o objeto settings com as chaves a alterar.",
			httpx.ErrorDetail{Field: "settings", Message: "Campo obrigatório."},
		))
		return
	}

	item, err := m.service.Update(
		c.Request.Context(),
		c.Param("id"),
		payload.Settings,
		resolveActor(m.actor, c),
		httpx.CorrelationID(c),
	)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, item)
}

func (m *Module) test(c *gin.Context) {
	result, err := m.service.Test(c.Request.Context(), c.Param("id"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}
