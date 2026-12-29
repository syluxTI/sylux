package settings

import (
	"io"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/audit"
	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

const maxBodyBytes = 1 << 20

type Module struct {
	service *Service
	session gin.HandlerFunc
	actor   ActorResolver
}

func New(
	db DB,
	store cache.Cache,
	recorder audit.Recorder,
	session gin.HandlerFunc,
	actor ActorResolver,
) *Module {
	return &Module{
		service: NewService(db, store, recorder),
		session: session,
		actor:   actor,
	}
}

func (m *Module) Service() *Service { return m.service }

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/settings")
	if m.session != nil {
		group.Use(m.session)
	}
	group.GET("", m.get)
	group.PUT("", m.put)
}

func (m *Module) get(c *gin.Context) {
	current, err := m.service.Get(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, current)
}

func (m *Module) put(c *gin.Context) {
	body, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, maxBodyBytes))
	if err != nil {
		httpx.Fail(c, httpx.Validation("Corpo da requisição excede o tamanho aceito ou não pôde ser lido."))
		return
	}

	updated, err := m.service.Update(
		c.Request.Context(),
		body,
		resolveActor(m.actor, c),
		httpx.CorrelationID(c),
	)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, updated)
}
