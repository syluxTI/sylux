package auth

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

const maxPasswordLength = 1024

type loginRequest struct {
	Password string `json:"password"`
}

type Module struct {
	cfg     Config
	service *Service
	csrf    *CSRFGuard
}

func New(cfg Config, pool Querier, cache Cache) *Module {
	normalized := cfg.Normalized()
	sessions := NewSessionStore(pool, normalized.SessionSecret, normalized.SessionTTL)
	throttle := NewThrottle(pool, cache, normalized.LoginMaxAttempts, normalized.LoginWindow)
	events := NewEventRecorder(pool)
	return &Module{
		cfg:     normalized,
		service: NewService(normalized, sessions, throttle, events),
		csrf:    NewCSRFGuard(normalized.AllowedOrigins),
	}
}

func (m *Module) Config() Config { return m.cfg }

func (m *Module) Service() *Service { return m.service }

func (m *Module) Sessions() *SessionStore { return m.service.Sessions() }

func (m *Module) Events() *EventRecorder { return m.service.Events() }

func (m *Module) CSRF() *CSRFGuard { return m.csrf }

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/auth")
	group.POST("/login", m.login)
	group.POST("/logout", m.logout)
	group.GET("/session", m.RequireSession(), m.session)
}

func (m *Module) login(c *gin.Context) {
	var body loginRequest
	if err := c.ShouldBindJSON(&body); err != nil {
		httpx.Fail(c, httpx.Validation("Corpo da requisição inválido.", httpx.ErrorDetail{
			Field:   "password",
			Message: "Informe a senha do administrador.",
		}))
		return
	}

	senha := strings.TrimSpace(body.Password)
	if senha == "" || len(senha) > maxPasswordLength {
		httpx.Fail(c, httpx.Validation("Senha inválida.", httpx.ErrorDetail{
			Field:   "password",
			Message: "A senha é obrigatória e deve ter no máximo " + strconv.Itoa(maxPasswordLength) + " caracteres.",
		}))
		return
	}

	meta := MetaFrom(c)
	previous := m.cfg.ReadSessionCookie(c)
	token, session, err := m.service.Login(c.Request.Context(), senha, previous, meta)
	if err != nil {
		var lockout *Lockout
		if errors.As(err, &lockout) {
			c.Header("Retry-After", strconv.Itoa(lockout.RetryAfterSeconds()))
			httpx.Fail(c, lockout.APIError())
			return
		}
		httpx.Fail(c, err)
		return
	}

	m.cfg.WriteSessionCookie(c, token, session.ExpiresAt)
	c.JSON(http.StatusOK, ToAdminSession(session))
}

func (m *Module) logout(c *gin.Context) {
	meta := MetaFrom(c)
	token := m.cfg.ReadSessionCookie(c)
	err := m.service.Logout(c.Request.Context(), token, meta)
	m.cfg.ClearSessionCookie(c)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.NoContent(c)
}

func (m *Module) session(c *gin.Context) {
	session, ok := MustSessionFrom(c)
	if !ok {
		return
	}
	current, err := m.service.Current(c.Request.Context(), session)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, current)
}
