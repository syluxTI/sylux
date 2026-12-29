package audit

import (
	"log/slog"

	"github.com/gin-gonic/gin"
)

type Option func(*Module)

func WithWorkerConfig(cfg WorkerConfig) Option {
	return func(m *Module) { m.workerConfig = cfg }
}

func WithChannel(channel string) Option {
	return func(m *Module) { m.workerConfig.Channel = channel }
}

func WithLogger(log *slog.Logger) Option {
	return func(m *Module) { m.log = log }
}

type Module struct {
	db           DB
	publisher    Publisher
	session      gin.HandlerFunc
	workerConfig WorkerConfig
	log          *slog.Logger

	recorder Recorder
	repo     *Repository
	handler  *Handler
	worker   *Worker
}

func New(db DB, publisher Publisher, session gin.HandlerFunc, opts ...Option) *Module {
	module := &Module{
		db:        db,
		publisher: publisher,
		session:   session,
		log:       slog.Default(),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(module)
		}
	}
	module.recorder = NewRecorder(db)
	module.repo = NewRepository(db)
	module.handler = NewHandler(module.repo)
	module.worker = NewWorker(db, publisher, module.workerConfig, module.log)
	return module
}

func (m *Module) Recorder() Recorder { return m.recorder }

func (m *Module) Repository() *Repository { return m.repo }

func (m *Module) Worker() *Worker { return m.worker }

func (m *Module) Register(r *gin.RouterGroup) {
	group := r.Group("/audit")
	if m.session != nil {
		group.Use(m.session)
	}
	group.GET("/events", m.handler.ListEvents)
	group.GET("/events/:id", m.handler.Event)
	group.GET("/outbox", m.handler.ListOutbox)
}
