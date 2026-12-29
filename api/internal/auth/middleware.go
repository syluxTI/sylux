package auth

import (
	"errors"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

var errInvalidSession = httpx.Unauthorized("Sessão ausente, expirada ou revogada.")

func (m *Module) RequireSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		token := m.cfg.ReadSessionCookie(c)
		if token == "" {
			httpx.Fail(c, errInvalidSession)
			return
		}
		session, err := m.service.Sessions().Resolve(c.Request.Context(), token)
		if err != nil {
			if errors.Is(err, ErrSessionNotFound) || errors.Is(err, ErrSessionExpired) || errors.Is(err, ErrSessionRevoked) {
				m.cfg.ClearSessionCookie(c)
				httpx.Fail(c, errInvalidSession)
				return
			}
			httpx.Fail(c, httpx.Internal("Não foi possível validar a sessão.", err))
			return
		}
		httpx.SetSession(c, session)
		c.Next()
	}
}

func SessionFrom(c *gin.Context) (Session, bool) {
	raw, ok := httpx.RawSession(c)
	if !ok {
		return Session{}, false
	}
	session, ok := raw.(Session)
	if !ok {
		return Session{}, false
	}
	return session, true
}

func MustSessionFrom(c *gin.Context) (Session, bool) {
	session, ok := SessionFrom(c)
	if !ok {
		httpx.Fail(c, errInvalidSession)
		return Session{}, false
	}
	return session, true
}
