package auth

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const throttleCachePrefix = "sylux:auth:throttle:"

var lockoutLadder = []time.Duration{
	1 * time.Minute,
	5 * time.Minute,
	15 * time.Minute,
	30 * time.Minute,
	60 * time.Minute,
}

type ThrottleState struct {
	Attempts    int
	FirstAt     time.Time
	BlockedTill *time.Time
}

func (s ThrottleState) Blocked(now time.Time) bool {
	return s.BlockedTill != nil && s.BlockedTill.After(now)
}

func (s ThrottleState) RetryAfter(now time.Time) time.Duration {
	if !s.Blocked(now) {
		return 0
	}
	return s.BlockedTill.Sub(now)
}

type Throttle struct {
	pool        Querier
	cache       Cache
	maxAttempts int
	window      time.Duration
}

func NewThrottle(pool Querier, cache Cache, maxAttempts int, window time.Duration) *Throttle {
	if maxAttempts <= 0 {
		maxAttempts = DefaultLoginAttempts
	}
	if window <= 0 {
		window = DefaultLoginWindow
	}
	return &Throttle{pool: pool, cache: cache, maxAttempts: maxAttempts, window: window}
}

func (t *Throttle) cacheEnabled() bool {
	return t.cache != nil && t.cache.Enabled()
}

func (t *Throttle) Blocked(ctx context.Context, key string) (time.Duration, error) {
	now := time.Now().UTC()

	if t.cacheEnabled() {
		var unix int64
		if found, err := t.cache.Get(ctx, throttleCachePrefix+key, &unix); err == nil && found {
			until := time.Unix(unix, 0).UTC()
			if until.After(now) {
				return until.Sub(now), nil
			}
		}
	}

	const query = `select tentativas, primeira_em, bloqueado_ate from auth_throttle where chave = $1`

	var state ThrottleState
	err := t.pool.QueryRow(ctx, query, key).Scan(&state.Attempts, &state.FirstAt, &state.BlockedTill)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, nil
		}
		return 0, err
	}
	if !state.Blocked(now) {
		if state.BlockedTill != nil && now.After(state.BlockedTill.Add(t.window)) {
			_ = t.Reset(ctx, key)
		}
		return 0, nil
	}
	t.rememberBlock(ctx, key, state.BlockedTill.UTC())
	return state.RetryAfter(now), nil
}

func (t *Throttle) Fail(ctx context.Context, key string) (ThrottleState, bool, error) {
	const upsert = `insert into auth_throttle (chave, tentativas, primeira_em, bloqueado_ate)
values ($1, 1, now(), null)
on conflict (chave) do update set
    tentativas = case
        when auth_throttle.bloqueado_ate is null and auth_throttle.primeira_em < now() - make_interval(secs => $2::double precision)
        then 1
        else auth_throttle.tentativas + 1
    end,
    primeira_em = case
        when auth_throttle.bloqueado_ate is null and auth_throttle.primeira_em < now() - make_interval(secs => $2::double precision)
        then now()
        else auth_throttle.primeira_em
    end
returning tentativas, primeira_em, bloqueado_ate`

	var state ThrottleState
	err := t.pool.QueryRow(ctx, upsert, key, t.window.Seconds()).
		Scan(&state.Attempts, &state.FirstAt, &state.BlockedTill)
	if err != nil {
		return ThrottleState{}, false, err
	}
	state.FirstAt = state.FirstAt.UTC()

	now := time.Now().UTC()
	if state.Attempts < t.maxAttempts {
		return state, false, nil
	}

	penalty := penaltyFor(state.Attempts, t.maxAttempts)
	until := now.Add(penalty)
	if state.BlockedTill != nil && state.BlockedTill.After(until) {
		until = state.BlockedTill.UTC()
	}

	const block = `update auth_throttle set bloqueado_ate = $2 where chave = $1
returning tentativas, primeira_em, bloqueado_ate`

	var blocked ThrottleState
	if err := t.pool.QueryRow(ctx, block, key, until).
		Scan(&blocked.Attempts, &blocked.FirstAt, &blocked.BlockedTill); err != nil {
		return state, false, err
	}
	blocked.FirstAt = blocked.FirstAt.UTC()
	if blocked.BlockedTill != nil {
		value := blocked.BlockedTill.UTC()
		blocked.BlockedTill = &value
		t.rememberBlock(ctx, key, value)
	}
	return blocked, true, nil
}

func (t *Throttle) Reset(ctx context.Context, key string) error {
	if t.cacheEnabled() {
		_ = t.cache.Delete(ctx, throttleCachePrefix+key)
	}
	const statement = `delete from auth_throttle where chave = $1`
	_, err := t.pool.Exec(ctx, statement, key)
	return err
}

func (t *Throttle) rememberBlock(ctx context.Context, key string, until time.Time) {
	if !t.cacheEnabled() {
		return
	}
	ttl := time.Until(until)
	if ttl <= 0 {
		return
	}
	_ = t.cache.Set(ctx, throttleCachePrefix+key, until.Unix(), ttl)
}

func penaltyFor(attempts, maxAttempts int) time.Duration {
	step := attempts - maxAttempts
	if step < 0 {
		step = 0
	}
	if step >= len(lockoutLadder) {
		step = len(lockoutLadder) - 1
	}
	return lockoutLadder[step]
}

func throttleKey(ip string) string {
	if ip == "" {
		return "login:sem-origem"
	}
	return "login:" + ip
}
