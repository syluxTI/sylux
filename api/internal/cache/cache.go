package cache

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"

	"github.com/syluxTI/sylux-api/internal/config"
)

type Cache interface {
	Get(ctx context.Context, key string, dest any) (bool, error)
	Set(ctx context.Context, key string, value any, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
	Ping(ctx context.Context) error
	Enabled() bool
}

func New(cfg *config.Config) (Cache, error) {
	if cfg == nil || !cfg.CacheEnabled() {
		return Disabled(), nil
	}

	options, err := redis.ParseURL(strings.TrimSpace(cfg.RedisURL))
	if err != nil {
		return nil, fmt.Errorf("cache: REDIS_URL inválida: %w", err)
	}

	prefix := strings.TrimSpace(cfg.CachePrefix)
	if prefix == "" {
		prefix = config.DefaultCachePrefix
	}

	ttl := cfg.CacheDefaultTTL
	if ttl <= 0 {
		ttl = config.DefaultCacheTTL
	}

	return &redisCache{
		client:     redis.NewClient(options),
		prefix:     prefix,
		defaultTTL: ttl,
	}, nil
}

func Disabled() Cache {
	return disabledCache{}
}

type StringCache interface {
	Cache
	GetString(ctx context.Context, key string) (string, bool, error)
	SetString(ctx context.Context, key string, value string, ttl time.Duration) error
	Del(ctx context.Context, key string) error
}

type Broadcaster interface {
	Publish(ctx context.Context, channel string, payload []byte) error
}

func Strings(c Cache) StringCache {
	if store, ok := c.(StringCache); ok {
		return store
	}
	return disabledCache{}
}

func AsBroadcaster(c Cache) (Broadcaster, bool) {
	if c == nil || !c.Enabled() {
		return nil, false
	}
	broadcaster, ok := c.(Broadcaster)
	return broadcaster, ok
}

func Close(c Cache) error {
	if closer, ok := c.(interface{ Close() error }); ok {
		return closer.Close()
	}
	return nil
}

type redisCache struct {
	client     *redis.Client
	prefix     string
	defaultTTL time.Duration
}

func (r *redisCache) key(raw string) string {
	return r.prefix + ":" + raw
}

func (r *redisCache) Get(ctx context.Context, key string, dest any) (bool, error) {
	if dest == nil {
		return false, errors.New("cache: destino nulo em Get")
	}
	payload, err := r.client.Get(ctx, r.key(key)).Bytes()
	if err != nil {
		if errors.Is(err, redis.Nil) {
			return false, nil
		}
		return false, fmt.Errorf("cache: falha ao ler a chave %q: %w", key, err)
	}
	if err := json.Unmarshal(payload, dest); err != nil {
		return false, fmt.Errorf("cache: conteúdo da chave %q não pôde ser decodificado: %w", key, err)
	}
	return true, nil
}

func (r *redisCache) Set(ctx context.Context, key string, value any, ttl time.Duration) error {
	payload, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("cache: valor da chave %q não pôde ser codificado: %w", key, err)
	}
	if ttl <= 0 {
		ttl = r.defaultTTL
	}
	if err := r.client.Set(ctx, r.key(key), payload, ttl).Err(); err != nil {
		return fmt.Errorf("cache: falha ao gravar a chave %q: %w", key, err)
	}
	return nil
}

func (r *redisCache) Delete(ctx context.Context, keys ...string) error {
	if len(keys) == 0 {
		return nil
	}
	prefixed := make([]string, 0, len(keys))
	for _, key := range keys {
		prefixed = append(prefixed, r.key(key))
	}
	if err := r.client.Del(ctx, prefixed...).Err(); err != nil {
		return fmt.Errorf("cache: falha ao remover chaves: %w", err)
	}
	return nil
}

func (r *redisCache) Ping(ctx context.Context) error {
	if err := r.client.Ping(ctx).Err(); err != nil {
		return fmt.Errorf("cache: Redis não respondeu ao ping: %w", err)
	}
	return nil
}

func (r *redisCache) GetString(ctx context.Context, key string) (string, bool, error) {
	value, err := r.client.Get(ctx, r.key(key)).Result()
	if err != nil {
		if errors.Is(err, redis.Nil) {
			return "", false, nil
		}
		return "", false, fmt.Errorf("cache: falha ao ler a chave %q: %w", key, err)
	}
	return value, true, nil
}

func (r *redisCache) SetString(ctx context.Context, key string, value string, ttl time.Duration) error {
	if ttl <= 0 {
		ttl = r.defaultTTL
	}
	if err := r.client.Set(ctx, r.key(key), value, ttl).Err(); err != nil {
		return fmt.Errorf("cache: falha ao gravar a chave %q: %w", key, err)
	}
	return nil
}

func (r *redisCache) Del(ctx context.Context, key string) error {
	return r.Delete(ctx, key)
}

func (r *redisCache) Publish(ctx context.Context, channel string, payload []byte) error {
	if err := r.client.Publish(ctx, channel, payload).Err(); err != nil {
		return fmt.Errorf("cache: falha ao publicar no canal %q: %w", channel, err)
	}
	return nil
}

func (r *redisCache) Enabled() bool { return true }

func (r *redisCache) Close() error { return r.client.Close() }

type disabledCache struct{}

func (disabledCache) Get(context.Context, string, any) (bool, error) { return false, nil }

func (disabledCache) Set(context.Context, string, any, time.Duration) error { return nil }

func (disabledCache) Delete(context.Context, ...string) error { return nil }

func (disabledCache) Ping(context.Context) error { return nil }

func (disabledCache) GetString(context.Context, string) (string, bool, error) {
	return "", false, nil
}

func (disabledCache) SetString(context.Context, string, string, time.Duration) error { return nil }

func (disabledCache) Del(context.Context, string) error { return nil }

func (disabledCache) Enabled() bool { return false }

type flight struct {
	done  chan struct{}
	value any
	err   error
}

type SingleFlight struct {
	mu      sync.Mutex
	flights map[string]*flight
}

func NewSingleFlight() *SingleFlight {
	return &SingleFlight{flights: make(map[string]*flight)}
}

func (s *SingleFlight) Do(key string, fn func() (any, error)) (any, error, bool) {
	s.mu.Lock()
	if s.flights == nil {
		s.flights = make(map[string]*flight)
	}
	if existing, ok := s.flights[key]; ok {
		s.mu.Unlock()
		<-existing.done
		return existing.value, existing.err, true
	}
	current := &flight{done: make(chan struct{})}
	s.flights[key] = current
	s.mu.Unlock()

	func() {
		defer func() {
			if recovered := recover(); recovered != nil {
				current.err = fmt.Errorf("cache: panic durante carga da chave %q: %v", key, recovered)
			}
		}()
		current.value, current.err = fn()
	}()

	s.mu.Lock()
	delete(s.flights, key)
	s.mu.Unlock()
	close(current.done)

	return current.value, current.err, false
}

func Fetch[T any](ctx context.Context, c Cache, flights *SingleFlight, key string, ttl time.Duration, load func(context.Context) (T, error)) (T, error) {
	var zero T
	if c == nil || !c.Enabled() {
		return load(ctx)
	}

	var cached T
	if found, err := c.Get(ctx, key, &cached); err == nil && found {
		return cached, nil
	}

	if flights == nil {
		value, err := load(ctx)
		if err != nil {
			return zero, err
		}
		_ = c.Set(ctx, key, value, ttl)
		return value, nil
	}

	raw, err, _ := flights.Do(key, func() (any, error) {
		var inner T
		if found, getErr := c.Get(ctx, key, &inner); getErr == nil && found {
			return inner, nil
		}
		value, loadErr := load(ctx)
		if loadErr != nil {
			return nil, loadErr
		}
		_ = c.Set(ctx, key, value, ttl)
		return value, nil
	})
	if err != nil {
		return zero, err
	}
	value, ok := raw.(T)
	if !ok {
		return zero, fmt.Errorf("cache: tipo inesperado ao resolver a chave %q", key)
	}
	return value, nil
}
