package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

type AdminSession struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	CreatedAt   string   `json:"createdAt"`
	ExpiresAt   *string  `json:"expiresAt"`
	LastSeenAt  *string  `json:"lastSeenAt"`
	IP          *string  `json:"ip"`
	UserAgent   *string  `json:"userAgent"`
	Permissions []string `json:"permissions"`
}

func ToAdminSession(session Session) AdminSession {
	expires := session.ExpiresAt.Format(time.RFC3339)
	lastSeen := session.LastSeenAt.Format(time.RFC3339)
	return AdminSession{
		ID:          session.ID.String(),
		Label:       AdminSessionLabel,
		CreatedAt:   session.CreatedAt.Format(time.RFC3339),
		ExpiresAt:   &expires,
		LastSeenAt:  &lastSeen,
		IP:          session.IP,
		UserAgent:   session.UserAgent,
		Permissions: PermissionsGrantedByBackend(),
	}
}

type Lockout struct {
	RetryAfter time.Duration
}

func (l *Lockout) Error() string {
	return "autenticação bloqueada temporariamente"
}

func (l *Lockout) RetryAfterSeconds() int {
	seconds := int(math.Ceil(l.RetryAfter.Seconds()))
	if seconds < 1 {
		seconds = 1
	}
	return seconds
}

func (l *Lockout) APIError() *httpx.APIError {
	return httpx.NewError(
		http.StatusTooManyRequests,
		httpx.CodeRateLimited,
		"Muitas tentativas de autenticação a partir desta origem. Tente novamente em "+
			strconv.Itoa(l.RetryAfterSeconds())+" segundos.",
	)
}

var errInvalidCredentials = httpx.Unauthorized("Credenciais inválidas.")

const (
	reasonSenhaIncorreta       = "senha incorreta"
	reasonHashIndisponivel     = "hash do administrador ausente ou ilegível"
	reasonBloqueioProgressivo  = "limite de tentativas de autenticação atingido"
	reasonSaidaDoAdministrador = "saída solicitada pelo administrador"
	reasonRevogacaoManual      = "revogação solicitada pelo administrador"
	reasonRotacaoDeToken       = "token de sessão rotacionado em nova autenticação"
)

type Service struct {
	cfg      Config
	sessions *SessionStore
	throttle *Throttle
	events   *EventRecorder

	fastMu  sync.RWMutex
	fastKey []byte
	fastSum []byte
}

func NewService(cfg Config, sessions *SessionStore, throttle *Throttle, events *EventRecorder) *Service {
	return &Service{cfg: cfg.Normalized(), sessions: sessions, throttle: throttle, events: events}
}

func (s *Service) Config() Config { return s.cfg }

func (s *Service) Sessions() *SessionStore { return s.sessions }

func (s *Service) Events() *EventRecorder { return s.events }

func (s *Service) Login(ctx context.Context, senha, previousToken string, meta RequestMeta) (string, Session, error) {
	matched, reason := s.verify(senha)
	if !matched {
		_ = s.events.RecordMeta(ctx, EventFailure, meta, reason, nil)
		return "", Session{}, errInvalidCredentials
	}

	token, session, err := s.sessions.Create(ctx, meta)
	if err != nil {
		return "", Session{}, httpx.Internal("Não foi possível abrir a sessão do administrador.", err)
	}

	id := session.ID
	_ = s.events.RecordMeta(ctx, EventLogin, meta, "", &id)
	s.rotateOut(ctx, previousToken, session.ID, meta)
	return token, session, nil
}

func (s *Service) rotateOut(ctx context.Context, previousToken string, current uuid.UUID, meta RequestMeta) {
	if previousToken == "" {
		return
	}
	previous, err := s.sessions.Resolve(ctx, previousToken)
	if err != nil || previous.ID == current {
		return
	}
	revoked, err := s.sessions.Revoke(ctx, previous.ID)
	if err != nil || !revoked {
		return
	}
	id := previous.ID
	_ = s.events.RecordMeta(ctx, EventRevocation, meta, reasonRotacaoDeToken, &id)
}

func (s *Service) fastMatch(senha string) bool {
	s.fastMu.RLock()
	defer s.fastMu.RUnlock()
	if s.fastSum == nil {
		return false
	}
	mac := hmac.New(sha256.New, s.fastKey)
	mac.Write([]byte(senha))
	return hmac.Equal(mac.Sum(nil), s.fastSum)
}

func (s *Service) rememberMatch(senha string) {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return
	}
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(senha))
	s.fastMu.Lock()
	s.fastKey, s.fastSum = key, mac.Sum(nil)
	s.fastMu.Unlock()
}

func (s *Service) verify(senha string) (bool, string) {
	if s.fastMatch(senha) {
		return true, ""
	}
	if AlgorithmOf(s.cfg.AdminPasswordHash) != Argon2id {
		Burn(senha)
		return false, reasonHashIndisponivel
	}
	matched, err := Verify(s.cfg.AdminPasswordHash, senha)
	if err != nil {
		Burn(senha)
		return false, reasonHashIndisponivel
	}
	if !matched {
		return false, reasonSenhaIncorreta
	}
	s.rememberMatch(senha)
	return true, ""
}

func (s *Service) Logout(ctx context.Context, plainToken string, meta RequestMeta) error {
	session, err := s.sessions.Resolve(ctx, plainToken)
	if err != nil {
		if errors.Is(err, ErrSessionNotFound) || errors.Is(err, ErrSessionExpired) || errors.Is(err, ErrSessionRevoked) {
			return errInvalidSession
		}
		return httpx.Internal("Não foi possível encerrar a sessão.", err)
	}
	if _, err := s.sessions.Revoke(ctx, session.ID); err != nil {
		return httpx.Internal("Não foi possível encerrar a sessão.", err)
	}
	id := session.ID
	_ = s.events.RecordMeta(ctx, EventLogout, meta, reasonSaidaDoAdministrador, &id)
	return nil
}

func (s *Service) Current(ctx context.Context, session Session) (AdminSession, error) {
	lastSeen, err := s.sessions.Touch(ctx, session.ID)
	if err != nil {
		if errors.Is(err, ErrSessionNotFound) {
			return AdminSession{}, errInvalidSession
		}
		return AdminSession{}, httpx.Internal("Não foi possível atualizar a sessão.", err)
	}
	session.LastSeenAt = lastSeen
	return ToAdminSession(session), nil
}

func (s *Service) RevokeByID(ctx context.Context, target Session, meta RequestMeta) error {
	revoked, err := s.sessions.Revoke(ctx, target.ID)
	if err != nil {
		return httpx.Internal("Não foi possível revogar a sessão.", err)
	}
	if !revoked {
		return httpx.Conflict("Esta sessão já estava encerrada.")
	}
	id := target.ID
	_ = s.events.RecordMeta(ctx, EventRevocation, meta, reasonRevogacaoManual, &id)
	return nil
}

func (s *Service) PurgeExpired(ctx context.Context) (int64, error) {
	return s.sessions.PurgeExpired(ctx)
}
