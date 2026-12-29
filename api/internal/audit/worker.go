package audit

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/google/uuid"
)

type Publisher interface {
	Publish(ctx context.Context, channel string, payload []byte) error
}

const (
	DefaultChannel            = "sylux.audit.events"
	DefaultBatchSize          = 50
	DefaultPollInterval       = 2 * time.Second
	DefaultBackoffBase        = 5 * time.Second
	DefaultBackoffCap         = 10 * time.Minute
	DefaultLockTTL            = 30 * time.Second
	DefaultDisabledRetryDelay = 5 * time.Minute
)

const publisherDisabledReason = "Publicação não realizada: distribuição via Redis desabilitada. O evento permanece persistido no PostgreSQL e a entrega continua pendente."

var errPublisherDisabled = errors.New("audit: publisher disabled")

type WorkerConfig struct {
	Channel            string
	BatchSize          int
	PollInterval       time.Duration
	BackoffBase        time.Duration
	BackoffCap         time.Duration
	LockTTL            time.Duration
	DisabledRetryDelay time.Duration
}

func (cfg WorkerConfig) withDefaults() WorkerConfig {
	if cfg.Channel == "" {
		cfg.Channel = DefaultChannel
	}
	if cfg.BatchSize <= 0 {
		cfg.BatchSize = DefaultBatchSize
	}
	if cfg.PollInterval <= 0 {
		cfg.PollInterval = DefaultPollInterval
	}
	if cfg.BackoffBase <= 0 {
		cfg.BackoffBase = DefaultBackoffBase
	}
	if cfg.BackoffCap <= 0 {
		cfg.BackoffCap = DefaultBackoffCap
	}
	if cfg.LockTTL <= 0 {
		cfg.LockTTL = DefaultLockTTL
	}
	if cfg.DisabledRetryDelay <= 0 {
		cfg.DisabledRetryDelay = DefaultDisabledRetryDelay
	}
	return cfg
}

type Worker struct {
	db        DB
	publisher Publisher
	cfg       WorkerConfig
	log       *slog.Logger
	id        string

	mu      sync.Mutex
	cancel  context.CancelFunc
	done    chan struct{}
	running bool
}

func NewWorker(db DB, publisher Publisher, cfg WorkerConfig, log *slog.Logger) *Worker {
	if log == nil {
		log = slog.Default()
	}
	return &Worker{
		db:        db,
		publisher: publisher,
		cfg:       cfg.withDefaults(),
		log:       log,
		id:        "audit-outbox-" + uuid.NewString(),
	}
}

func (w *Worker) Enabled() bool {
	return w.publisher != nil
}

func (w *Worker) Start(ctx context.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.running || w.db == nil {
		return
	}
	loopCtx, cancel := context.WithCancel(ctx)
	done := make(chan struct{})
	w.cancel = cancel
	w.done = done
	w.running = true

	if w.publisher == nil {
		w.log.Warn("audit outbox worker iniciado sem publicador", "detail", publisherDisabledReason)
	}

	go w.loop(loopCtx, done)
}

func (w *Worker) Stop() {
	w.mu.Lock()
	cancel := w.cancel
	done := w.done
	w.cancel = nil
	w.done = nil
	w.running = false
	w.mu.Unlock()

	if cancel == nil {
		return
	}
	cancel()
	<-done
}

func (w *Worker) loop(ctx context.Context, done chan struct{}) {
	defer close(done)
	ticker := time.NewTicker(w.cfg.PollInterval)
	defer ticker.Stop()

	for {
		if err := w.Drain(ctx); err != nil && !errors.Is(err, context.Canceled) {
			w.log.Error("falha ao drenar o outbox de auditoria", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

const reclaimStaleSQL = `
UPDATE audit_outbox
SET status = 'pending', locked_by = NULL, locked_until = NULL
WHERE status = 'processing' AND locked_until IS NOT NULL AND locked_until < now()`

const claimBatchSQL = `
WITH claimed AS (
    SELECT id
    FROM audit_outbox
    WHERE status IN ('pending', 'failed') AND next_attempt_at <= now()
    ORDER BY next_attempt_at ASC, created_at ASC
    LIMIT $1
    FOR UPDATE SKIP LOCKED
)
UPDATE audit_outbox AS o
SET status = 'processing',
    locked_by = $2,
    locked_until = now() + ($3::bigint * interval '1 millisecond')
FROM claimed
WHERE o.id = claimed.id
RETURNING o.id, COALESCE(o.product, ''), COALESCE(o.event_type, ''), o.payload, o.attempts`

const markPublishedSQL = `
UPDATE audit_outbox
SET status = 'published', last_error = NULL, last_attempt_at = now(), locked_by = NULL, locked_until = NULL
WHERE id = $1`

const markFailedSQL = `
UPDATE audit_outbox
SET status = 'failed',
    attempts = attempts + 1,
    last_error = $2,
    last_attempt_at = now(),
    next_attempt_at = now() + ($3::bigint * interval '1 millisecond'),
    locked_by = NULL,
    locked_until = NULL
WHERE id = $1`

const markUndeliveredSQL = `
UPDATE audit_outbox
SET status = 'pending',
    last_error = $2,
    last_attempt_at = now(),
    next_attempt_at = now() + ($3::bigint * interval '1 millisecond'),
    locked_by = NULL,
    locked_until = NULL
WHERE id = $1`

type claimedEntry struct {
	id        string
	product   string
	eventType string
	payload   []byte
	attempts  int
}

func (w *Worker) Drain(ctx context.Context) error {
	for {
		processed, err := w.processBatch(ctx)
		if err != nil {
			return err
		}
		if processed < w.cfg.BatchSize {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}
	}
}

func (w *Worker) processBatch(ctx context.Context) (int, error) {
	if w.db == nil {
		return 0, nil
	}
	if _, err := w.db.Exec(ctx, reclaimStaleSQL); err != nil {
		return 0, err
	}

	rows, err := w.db.Query(ctx, claimBatchSQL, w.cfg.BatchSize, w.id, w.cfg.LockTTL.Milliseconds())
	if err != nil {
		return 0, err
	}

	batch := make([]claimedEntry, 0, w.cfg.BatchSize)
	for rows.Next() {
		var entry claimedEntry
		if scanErr := rows.Scan(&entry.id, &entry.product, &entry.eventType, &entry.payload, &entry.attempts); scanErr != nil {
			rows.Close()
			return 0, scanErr
		}
		batch = append(batch, entry)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}

	for _, entry := range batch {
		w.deliver(ctx, entry)
	}
	return len(batch), nil
}

func (w *Worker) deliver(ctx context.Context, entry claimedEntry) {
	err := w.publish(ctx, entry)
	switch {
	case err == nil:
		if _, updateErr := w.db.Exec(ctx, markPublishedSQL, entry.id); updateErr != nil {
			w.log.Error("falha ao marcar entrada do outbox como publicada", "entry", entry.id, "error", updateErr)
		}
	case errors.Is(err, errPublisherDisabled):
		delay := w.cfg.DisabledRetryDelay
		if _, updateErr := w.db.Exec(ctx, markUndeliveredSQL, entry.id, publisherDisabledReason, delay.Milliseconds()); updateErr != nil {
			w.log.Error("falha ao devolver entrada do outbox para pendente", "entry", entry.id, "error", updateErr)
		}
	default:
		delay := w.backoff(entry.attempts)
		if _, updateErr := w.db.Exec(ctx, markFailedSQL, entry.id, err.Error(), delay.Milliseconds()); updateErr != nil {
			w.log.Error("falha ao marcar entrada do outbox como falha", "entry", entry.id, "error", updateErr)
		}
	}
}

func (w *Worker) publish(ctx context.Context, entry claimedEntry) error {
	if w.publisher == nil {
		return errPublisherDisabled
	}
	return w.publisher.Publish(ctx, w.cfg.Channel, entry.payload)
}

func (w *Worker) backoff(attempts int) time.Duration {
	delay := w.cfg.BackoffBase
	for i := 0; i < attempts; i++ {
		delay *= 2
		if delay >= w.cfg.BackoffCap {
			return w.cfg.BackoffCap
		}
	}
	if delay > w.cfg.BackoffCap {
		return w.cfg.BackoffCap
	}
	return delay
}
