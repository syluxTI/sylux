package products

import (
	"context"
	"time"

	"github.com/syluxTI/sylux-api/internal/integrations"
)

const (
	KeyAquiles   = "aquiles"
	KeyLoopgate  = "loopgate"
	KeyHorsepass = "horsepass"
)

const (
	StateUnconfigured = "unconfigured"
	StateOnline       = "online"
)

var Keys = []string{KeyAquiles, KeyLoopgate, KeyHorsepass}

type CredentialStore interface {
	ProductCredentials(ctx context.Context, id string) (integrations.ProductCredentials, error)
}

type ServiceStatus struct {
	State     string  `json:"state"`
	LatencyMs *int    `json:"latencyMs"`
	CheckedAt *string `json:"checkedAt"`
	Detail    *string `json:"detail"`
	Version   *string `json:"version"`
}

type Metric struct {
	Key    *string  `json:"key"`
	Label  *string  `json:"label"`
	Value  *float64 `json:"value"`
	Unit   *string  `json:"unit"`
	Format *string  `json:"format"`
}

type Summary struct {
	Product      *string  `json:"product"`
	Status       *string  `json:"status"`
	StatusDetail *string  `json:"statusDetail"`
	Headline     *Metric  `json:"headline"`
	Metrics      []Metric `json:"metrics"`
	LastEventAt  *string  `json:"lastEventAt"`
	UpdatedAt    *string  `json:"updatedAt"`
}

type Adapter interface {
	ID() string
	Name() string
	Summary(ctx context.Context) (Summary, error)
	Overview(ctx context.Context) (any, error)
}

type Registry struct {
	aquiles   *Aquiles
	loopgate  *Loopgate
	horsepass *Horsepass
}

func NewRegistry(aquiles *Aquiles, loopgate *Loopgate, horsepass *Horsepass) *Registry {
	return &Registry{aquiles: aquiles, loopgate: loopgate, horsepass: horsepass}
}

func (r *Registry) Aquiles() *Aquiles     { return r.aquiles }
func (r *Registry) Loopgate() *Loopgate   { return r.loopgate }
func (r *Registry) Horsepass() *Horsepass { return r.horsepass }

func (r *Registry) Adapter(id string) (Adapter, bool) {
	switch id {
	case KeyAquiles:
		if r.aquiles == nil {
			return nil, false
		}
		return r.aquiles, true
	case KeyLoopgate:
		if r.loopgate == nil {
			return nil, false
		}
		return r.loopgate, true
	case KeyHorsepass:
		if r.horsepass == nil {
			return nil, false
		}
		return r.horsepass, true
	}
	return nil, false
}

func text(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func nowStamp() *string {
	formatted := time.Now().UTC().Format(time.RFC3339Nano)
	return &formatted
}

func unconfiguredStatus(detail string) ServiceStatus {
	return ServiceStatus{
		State:     StateUnconfigured,
		LatencyMs: nil,
		CheckedAt: nowStamp(),
		Detail:    text(detail),
		Version:   nil,
	}
}

func unconfiguredSummary(product, detail string) Summary {
	key := product
	state := StateUnconfigured
	return Summary{
		Product:      &key,
		Status:       &state,
		StatusDetail: text(detail),
		Headline:     nil,
		Metrics:      nil,
		LastEventAt:  nil,
		UpdatedAt:    nowStamp(),
	}
}

func credentialsOf(
	ctx context.Context,
	store CredentialStore,
	id string,
) (integrations.ProductCredentials, error) {
	if store == nil {
		return integrations.ProductCredentials{ID: id}, nil
	}
	return store.ProductCredentials(ctx, id)
}
