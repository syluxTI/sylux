package dashboard

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/cache"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

type Module struct {
	service *Service
	session gin.HandlerFunc
}

func New(db DB, store cache.Cache, session gin.HandlerFunc) *Module {
	return &Module{service: NewService(db, store), session: session}
}

func (m *Module) Service() *Service { return m.service }

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/dashboard")
	if m.session != nil {
		group.Use(m.session)
	}
	group.GET("/overview", m.overview)
}

func (m *Module) overview(c *gin.Context) {
	hours := DefaultPeriodHours
	if raw := httpx.QueryTrimmed(c, "periodHours"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < MinPeriodHours || parsed > MaxPeriodHours {
			httpx.Fail(c, httpx.Validation(
				"Período inválido.",
				httpx.ErrorDetail{
					Field:   "periodHours",
					Message: "Informe um número de horas entre " + strconv.Itoa(MinPeriodHours) + " e " + strconv.Itoa(MaxPeriodHours) + ".",
				},
			))
			return
		}
		hours = parsed
	}

	result, err := m.service.Overview(c.Request.Context(), hours)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}
