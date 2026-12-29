package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const sessionTokenBytes = 32

var (
	ErrSessionNotFound = errors.New("sessão não encontrada")
	ErrSessionExpired  = errors.New("sessão expirada")
	ErrSessionRevoked  = errors.New("sessão revogada")
	ErrEmptySecret     = errors.New("segredo de sessão ausente")
)

type Session struct {
	ID         uuid.UUID
	CreatedAt  time.Time
	LastSeenAt time.Time
	ExpiresAt  time.Time
	RevokedAt  *time.Time
	IP         *string
	UserAgent  *string
}

func (s Session) Active(now time.Time) bool {
	return s.RevokedAt == nil && s.ExpiresAt.After(now)
}

type SessionStore struct {
	pool   Querier
	secret []byte
	ttl    time.Duration
}

func NewSessionStore(pool Querier, secret string, ttl time.Duration) *SessionStore {
	if ttl <= 0 {
		ttl = DefaultSessionTTL
	}
	return &SessionStore{pool: pool, secret: []byte(secret), ttl: ttl}
}

func (s *SessionStore) TTL() time.Duration {
	return s.ttl
}

func (s *SessionStore) Fingerprint(plainToken string) (string, error) {
	if len(s.secret) == 0 {
		return "", ErrEmptySecret
	}
	mac := hmac.New(sha256.New, s.secret)
	if _, err := mac.Write([]byte(plainToken)); err != nil {
		return "", err
	}
	return hex.EncodeToString(mac.Sum(nil)), nil
}

func (s *SessionStore) Create(ctx context.Context, meta RequestMeta) (string, Session, error) {
	raw := make([]byte, sessionTokenBytes)
	if _, err := rand.Read(raw); err != nil {
		return "", Session{}, fmt.Errorf("não foi possível gerar token de sessão: %w", err)
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	fingerprint, err := s.Fingerprint(token)
	if err != nil {
		return "", Session{}, err
	}

	id := uuid.New()
	now := time.Now().UTC()
	expires := now.Add(s.ttl)

	const statement = `insert into admin_sessions (id, token_hash, created_at, last_seen_at, expires_at, ip, user_agent)
values ($1, $2, $3, $3, $4, cast(nullif($5, '') as inet), nullif($6, ''))`

	if _, err := s.pool.Exec(ctx, statement, id, fingerprint, now, expires, meta.IP, meta.UserAgent); err != nil {
		return "", Session{}, fmt.Errorf("não foi possível registrar a sessão: %w", err)
	}

	return token, Session{
		ID:         id,
		CreatedAt:  now,
		LastSeenAt: now,
		ExpiresAt:  expires,
		IP:         meta.IPPointer(),
		UserAgent:  meta.UserAgentPointer(),
	}, nil
}

func (s *SessionStore) Resolve(ctx context.Context, plainToken string) (Session, error) {
	if plainToken == "" {
		return Session{}, ErrSessionNotFound
	}
	fingerprint, err := s.Fingerprint(plainToken)
	if err != nil {
		return Session{}, err
	}

	const query = `select id, created_at, last_seen_at, expires_at, revoked_at, host(ip), user_agent
from admin_sessions
where token_hash = $1`

	session, err := scanSession(s.pool.QueryRow(ctx, query, fingerprint))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Session{}, ErrSessionNotFound
		}
		return Session{}, err
	}
	if session.RevokedAt != nil {
		return Session{}, ErrSessionRevoked
	}
	if !session.ExpiresAt.After(time.Now().UTC()) {
		return Session{}, ErrSessionExpired
	}
	return session, nil
}

func (s *SessionStore) Get(ctx context.Context, id uuid.UUID) (Session, error) {
	const query = `select id, created_at, last_seen_at, expires_at, revoked_at, host(ip), user_agent
from admin_sessions
where id = $1`

	session, err := scanSession(s.pool.QueryRow(ctx, query, id))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Session{}, ErrSessionNotFound
		}
		return Session{}, err
	}
	return session, nil
}

func (s *SessionStore) Touch(ctx context.Context, id uuid.UUID) (time.Time, error) {
	const statement = `update admin_sessions
set last_seen_at = now()
where id = $1 and revoked_at is null and expires_at > now()
returning last_seen_at`

	var lastSeen time.Time
	if err := s.pool.QueryRow(ctx, statement, id).Scan(&lastSeen); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return time.Time{}, ErrSessionNotFound
		}
		return time.Time{}, err
	}
	return lastSeen.UTC(), nil
}

func (s *SessionStore) Revoke(ctx context.Context, id uuid.UUID) (bool, error) {
	const statement = `update admin_sessions
set revoked_at = now()
where id = $1 and revoked_at is null`

	tag, err := s.pool.Exec(ctx, statement, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (s *SessionStore) RevokeAllExcept(ctx context.Context, id uuid.UUID) (int64, error) {
	const statement = `update admin_sessions
set revoked_at = now()
where id <> $1 and revoked_at is null`

	tag, err := s.pool.Exec(ctx, statement, id)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (s *SessionStore) PurgeExpired(ctx context.Context) (int64, error) {
	const statement = `delete from admin_sessions where expires_at <= now()`

	tag, err := s.pool.Exec(ctx, statement)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (s *SessionStore) ListActive(ctx context.Context) ([]Session, error) {
	const query = `select id, created_at, last_seen_at, expires_at, revoked_at, host(ip), user_agent
from admin_sessions
where revoked_at is null and expires_at > now()
order by last_seen_at desc, created_at desc`

	rows, err := s.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sessions := make([]Session, 0)
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return sessions, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanSession(row rowScanner) (Session, error) {
	var (
		session   Session
		revoked   *time.Time
		ip        *string
		userAgent *string
	)
	if err := row.Scan(
		&session.ID,
		&session.CreatedAt,
		&session.LastSeenAt,
		&session.ExpiresAt,
		&revoked,
		&ip,
		&userAgent,
	); err != nil {
		return Session{}, err
	}
	session.CreatedAt = session.CreatedAt.UTC()
	session.LastSeenAt = session.LastSeenAt.UTC()
	session.ExpiresAt = session.ExpiresAt.UTC()
	if revoked != nil {
		value := revoked.UTC()
		session.RevokedAt = &value
	}
	session.IP = ip
	session.UserAgent = userAgent
	return session, nil
}

func (c Config) WriteSessionCookie(ctx *gin.Context, token string, expiresAt time.Time) {
	maxAge := int(time.Until(expiresAt).Seconds())
	if maxAge < 0 {
		maxAge = 0
	}
	http.SetCookie(ctx.Writer, &http.Cookie{
		Name:     c.CookieName,
		Value:    token,
		Path:     c.CookiePath,
		Domain:   c.CookieDomain,
		Expires:  expiresAt,
		MaxAge:   maxAge,
		HttpOnly: c.CookieHTTPOnly,
		Secure:   c.CookieSecure,
		SameSite: c.CookieSameSite,
	})
}

func (c Config) ClearSessionCookie(ctx *gin.Context) {
	http.SetCookie(ctx.Writer, &http.Cookie{
		Name:     c.CookieName,
		Value:    "",
		Path:     c.CookiePath,
		Domain:   c.CookieDomain,
		Expires:  time.Unix(0, 0).UTC(),
		MaxAge:   -1,
		HttpOnly: c.CookieHTTPOnly,
		Secure:   c.CookieSecure,
		SameSite: c.CookieSameSite,
	})
}

func (c Config) ReadSessionCookie(ctx *gin.Context) string {
	cookie, err := ctx.Request.Cookie(c.CookieName)
	if err != nil || cookie == nil {
		return ""
	}
	return cookie.Value
}
