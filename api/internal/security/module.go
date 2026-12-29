package security

import (
	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/auth"
)

type Module struct {
	cfg            auth.Config
	pool           auth.Querier
	sessions       *auth.SessionStore
	service        *auth.Service
	events         *auth.EventRecorder
	csrf           *auth.CSRFGuard
	requireSession gin.HandlerFunc
	limits         RateLimitSource
}

func New(authn *auth.Module, pool auth.Querier, limits RateLimitSource) *Module {
	return &Module{
		cfg:            authn.Config(),
		pool:           pool,
		sessions:       authn.Sessions(),
		service:        authn.Service(),
		events:         authn.Events(),
		csrf:           authn.CSRF(),
		requireSession: authn.RequireSession(),
		limits:         limits,
	}
}

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/security", m.requireSession)
	group.GET("/sessions", m.listSessions)
	group.DELETE("/sessions/:id", m.revokeSession)
	group.GET("/auth-events", m.listAuthEvents)
	group.GET("/rate-limits", m.listRateLimits)
	group.GET("/posture", m.readPosture)
}
