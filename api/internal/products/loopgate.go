package products

import (
	"context"

	"github.com/syluxTI/sylux-api/internal/httpx"
	"github.com/syluxTI/sylux-api/internal/integrations"
)

const (
	loopgateName   = "Loopgate"
	loopgateDetail = "O Loopgate não tem credencial registrada nesta instalação."
)

var (
	LoopgateProfileFilters = []string{"all", "published", "unpublished"}
	LoopgateLinkSorts      = []string{"clicks", "position", "platform", "updatedAt", "username"}
	LoopgateDirections     = []string{"asc", "desc"}
	LoopgatePlatforms      = []string{
		"INSTAGRAM", "TIKTOK", "YOUTUBE", "X", "LINKEDIN", "GITHUB", "WHATSAPP", "TELEGRAM",
		"FACEBOOK", "THREADS", "PINTEREST", "SPOTIFY", "TWITCH", "DISCORD", "BEHANCE",
		"DRIBBBLE", "MEDIUM", "SUBSTACK", "EMAIL", "WEBSITE", "CUSTOM",
	}
)

type LoopgateBackground struct {
	Style    string   `json:"style"`
	Colors   []string `json:"colors"`
	ImageURL *string  `json:"imageUrl"`
	Overlay  float64  `json:"overlay"`
	Angle    *float64 `json:"angle"`
}

type LoopgateSubscription struct {
	Plan             string  `json:"plan"`
	Status           string  `json:"status"`
	StartedAt        string  `json:"startedAt"`
	CurrentPeriodEnd string  `json:"currentPeriodEnd"`
	TrialUsedAt      *string `json:"trialUsedAt"`
	CanceledAt       *string `json:"canceledAt"`
}

type LoopgateAccount struct {
	ID            string                `json:"id"`
	Email         string                `json:"email"`
	EmailVerified bool                  `json:"emailVerified"`
	Name          *string               `json:"name"`
	AvatarURL     *string               `json:"avatarUrl"`
	Role          string                `json:"role"`
	LastLoginAt   *string               `json:"lastLoginAt"`
	CreatedAt     string                `json:"createdAt"`
	DeletedAt     *string               `json:"deletedAt"`
	Subscription  *LoopgateSubscription `json:"subscription"`
}

type LoopgateProfileSummary struct {
	ID              string  `json:"id"`
	Username        string  `json:"username"`
	DisplayName     string  `json:"displayName"`
	Headline        *string `json:"headline"`
	AvatarURL       *string `json:"avatarUrl"`
	Theme           string  `json:"theme"`
	AccentColor     string  `json:"accentColor"`
	IsPublished     bool    `json:"isPublished"`
	Views           int64   `json:"views"`
	LinkCount       int     `json:"linkCount"`
	ActiveLinkCount int     `json:"activeLinkCount"`
	Clicks          int64   `json:"clicks"`
	CreatedAt       string  `json:"createdAt"`
	UpdatedAt       string  `json:"updatedAt"`
}

type LoopgateProfileLink struct {
	ID               string  `json:"id"`
	Platform         string  `json:"platform"`
	Label            *string `json:"label"`
	Handle           *string `json:"handle"`
	URL              string  `json:"url"`
	Position         int     `json:"position"`
	TileSize         string  `json:"tileSize"`
	IsActive         bool    `json:"isActive"`
	Clicks           int64   `json:"clicks"`
	CoverURL         *string `json:"coverUrl"`
	CoverType        string  `json:"coverType"`
	CoverMuted       bool    `json:"coverMuted"`
	AutoCoverURL     *string `json:"autoCoverUrl"`
	AutoCoverType    *string `json:"autoCoverType"`
	AutoCoverSource  *string `json:"autoCoverSource"`
	AutoCoverAt      *string `json:"autoCoverAt"`
	PreviewFetchedAt *string `json:"previewFetchedAt"`
	TrailerStatus    *string `json:"trailerStatus"`
	TrailerSource    *string `json:"trailerSource"`
	TrailerModel     *string `json:"trailerModel"`
	TrailerError     *string `json:"trailerError"`
	TrailerUpdatedAt *string `json:"trailerUpdatedAt"`
	CreatedAt        string  `json:"createdAt"`
	UpdatedAt        string  `json:"updatedAt"`
}

type LoopgateClickEvent struct {
	ID        string  `json:"id"`
	LinkID    string  `json:"linkId"`
	Referrer  *string `json:"referrer"`
	UserAgent *string `json:"userAgent"`
	CreatedAt string  `json:"createdAt"`
}

type LoopgateClickBucket struct {
	Date   string `json:"date"`
	Clicks int64  `json:"clicks"`
}

type LoopgateProfileDetail struct {
	Profile      LoopgateProfileSummary `json:"profile"`
	Bio          *string                `json:"bio"`
	TasteNotes   *string                `json:"tasteNotes"`
	Background   *LoopgateBackground    `json:"background"`
	PublicURL    *string                `json:"publicUrl"`
	Account      *LoopgateAccount       `json:"account"`
	Links        []LoopgateProfileLink  `json:"links"`
	ClicksSeries []LoopgateClickBucket  `json:"clicksSeries"`
	RecentClicks []LoopgateClickEvent   `json:"recentClicks"`
}

type LoopgateLinkRow struct {
	ID               string  `json:"id"`
	ProfileID        string  `json:"profileId"`
	Username         string  `json:"username"`
	DisplayName      string  `json:"displayName"`
	Platform         string  `json:"platform"`
	Label            *string `json:"label"`
	Handle           *string `json:"handle"`
	URL              string  `json:"url"`
	Position         int     `json:"position"`
	TileSize         string  `json:"tileSize"`
	IsActive         bool    `json:"isActive"`
	Clicks           int64   `json:"clicks"`
	CoverType        string  `json:"coverType"`
	HasCover         bool    `json:"hasCover"`
	AutoCoverSource  *string `json:"autoCoverSource"`
	PreviewFetchedAt *string `json:"previewFetchedAt"`
	TrailerStatus    *string `json:"trailerStatus"`
	LastClickAt      *string `json:"lastClickAt"`
	CreatedAt        string  `json:"createdAt"`
	UpdatedAt        string  `json:"updatedAt"`
}

type LoopgateProfileCounts struct {
	Total       int64 `json:"total"`
	Published   int64 `json:"published"`
	Unpublished int64 `json:"unpublished"`
}

type LoopgateLinkCounts struct {
	Total       int64 `json:"total"`
	Active      int64 `json:"active"`
	WithCover   int64 `json:"withCover"`
	WithTrailer int64 `json:"withTrailer"`
}

type LoopgateClickCounts struct {
	Total   int64  `json:"total"`
	Last24h *int64 `json:"last24h"`
	Last7d  *int64 `json:"last7d"`
}

type LoopgatePlatformUsage struct {
	Platform string `json:"platform"`
	Links    int64  `json:"links"`
	Clicks   int64  `json:"clicks"`
}

type LoopgateOverview struct {
	Status           ServiceStatus           `json:"status"`
	PublicURL        *string                 `json:"publicUrl"`
	Profiles         LoopgateProfileCounts   `json:"profiles"`
	Links            LoopgateLinkCounts      `json:"links"`
	Clicks           LoopgateClickCounts     `json:"clicks"`
	Views            int64                   `json:"views"`
	ClicksSeries     []LoopgateClickBucket   `json:"clicksSeries"`
	TrailersByStatus map[string]int64        `json:"trailersByStatus"`
	TopPlatforms     []LoopgatePlatformUsage `json:"topPlatforms"`
	ClaudeEnabled    *bool                   `json:"claudeEnabled"`
}

type LoopgateDomain struct {
	Host      string  `json:"host"`
	Kind      string  `json:"kind"`
	Origin    *string `json:"origin"`
	Secure    bool    `json:"secure"`
	State     string  `json:"state"`
	CheckedAt *string `json:"checkedAt"`
	Detail    *string `json:"detail"`
	Profiles  *int64  `json:"profiles"`
}

type LoopgateProfileQuery struct {
	Page     int
	PageSize int
	Search   string
	Status   string
}

type LoopgateLinkQuery struct {
	Page       int
	PageSize   int
	Sort       string
	Direction  string
	Platform   string
	ActiveOnly bool
}

type LoopgateRemote interface {
	Overview(ctx context.Context) (LoopgateOverview, error)
	Profiles(ctx context.Context, query LoopgateProfileQuery) (httpx.Page[LoopgateProfileSummary], error)
	Profile(ctx context.Context, id string) (LoopgateProfileDetail, error)
	Links(ctx context.Context, query LoopgateLinkQuery) (httpx.Page[LoopgateLinkRow], error)
	Domains(ctx context.Context) ([]LoopgateDomain, error)
}

type LoopgateRemoteFactory func(
	ctx context.Context,
	credentials integrations.ProductCredentials,
) (LoopgateRemote, error)

type Loopgate struct {
	store  CredentialStore
	remote LoopgateRemoteFactory
}

func NewLoopgate(store CredentialStore, remote LoopgateRemoteFactory) *Loopgate {
	return &Loopgate{store: store, remote: remote}
}

func (l *Loopgate) ID() string   { return KeyLoopgate }
func (l *Loopgate) Name() string { return loopgateName }

func (l *Loopgate) connect(ctx context.Context) (LoopgateRemote, error) {
	credentials, err := credentialsOf(ctx, l.store, KeyLoopgate)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || l.remote == nil {
		return nil, httpx.IntegrationUnconfigured(loopgateName)
	}
	remote, err := l.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(loopgateName, err)
	}
	return remote, nil
}

func (l *Loopgate) Summary(ctx context.Context) (Summary, error) {
	credentials, err := credentialsOf(ctx, l.store, KeyLoopgate)
	if err != nil {
		return Summary{}, err
	}
	if !credentials.Configured || l.remote == nil {
		return unconfiguredSummary(KeyLoopgate, loopgateDetail), nil
	}
	remote, err := l.remote(ctx, credentials)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(loopgateName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(loopgateName, err)
	}
	return loopgateSummaryOf(overview), nil
}

func loopgateSummaryOf(overview LoopgateOverview) Summary {
	key := KeyLoopgate
	state := overview.Status.State
	format := "number"
	headlineKey := "clicks"
	headlineLabel := "Cliques registrados"
	headlineValue := float64(overview.Clicks.Total)
	return Summary{
		Product:      &key,
		Status:       &state,
		StatusDetail: overview.Status.Detail,
		Headline: &Metric{
			Key:    &headlineKey,
			Label:  &headlineLabel,
			Value:  &headlineValue,
			Format: &format,
		},
		Metrics: []Metric{
			countMetric("profiles", "Perfis", int(overview.Profiles.Total), format),
			countMetric("links", "Links", int(overview.Links.Total), format),
			countMetric("views", "Visualizações", int(overview.Views), format),
		},
		LastEventAt: nil,
		UpdatedAt:   nowStamp(),
	}
}

func (l *Loopgate) Overview(ctx context.Context) (any, error) {
	credentials, err := credentialsOf(ctx, l.store, KeyLoopgate)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || l.remote == nil {
		return LoopgateOverview{
			Status:           unconfiguredStatus(loopgateDetail),
			PublicURL:        nil,
			Profiles:         LoopgateProfileCounts{},
			Links:            LoopgateLinkCounts{},
			Clicks:           LoopgateClickCounts{},
			Views:            0,
			ClicksSeries:     []LoopgateClickBucket{},
			TrailersByStatus: map[string]int64{},
			TopPlatforms:     []LoopgatePlatformUsage{},
			ClaudeEnabled:    nil,
		}, nil
	}
	remote, err := l.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(loopgateName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(loopgateName, err)
	}
	return overview, nil
}

func (l *Loopgate) Profiles(ctx context.Context, query LoopgateProfileQuery) (httpx.Page[LoopgateProfileSummary], error) {
	remote, err := l.connect(ctx)
	if err != nil {
		return httpx.Page[LoopgateProfileSummary]{}, err
	}
	return remote.Profiles(ctx, query)
}

func (l *Loopgate) Profile(ctx context.Context, id string) (LoopgateProfileDetail, error) {
	remote, err := l.connect(ctx)
	if err != nil {
		return LoopgateProfileDetail{}, err
	}
	return remote.Profile(ctx, id)
}

func (l *Loopgate) Links(ctx context.Context, query LoopgateLinkQuery) (httpx.Page[LoopgateLinkRow], error) {
	remote, err := l.connect(ctx)
	if err != nil {
		return httpx.Page[LoopgateLinkRow]{}, err
	}
	return remote.Links(ctx, query)
}

func (l *Loopgate) Domains(ctx context.Context) ([]LoopgateDomain, error) {
	remote, err := l.connect(ctx)
	if err != nil {
		return nil, err
	}
	return remote.Domains(ctx)
}
