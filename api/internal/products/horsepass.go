package products

import (
	"context"

	"github.com/syluxTI/sylux-api/internal/httpx"
	"github.com/syluxTI/sylux-api/internal/integrations"
)

const (
	horsepassName   = "Horsepass"
	horsepassDetail = "O Horsepass não tem credencial registrada nesta instalação."
)

var (
	HorsepassEventStatuses   = []string{"DRAFT", "ACTIVE", "ARCHIVED"}
	HorsepassReportPeriods   = []string{"ALL", "DAY1", "DAY2", "POST"}
	HorsepassReconciliations = []string{"REGISTERED", "CHECKED", "DIVERGENT"}
	HorsepassPaymentMethods  = []string{"PIX", "CREDIT", "DEBIT", "TRANSFER", "CASH"}
)

type HorsepassEventDay struct {
	Date     string `json:"date"`
	DayIndex *int   `json:"dayIndex"`
	IsLive   bool   `json:"isLive"`
}

type HorsepassEvent struct {
	ID                             string             `json:"id"`
	Slug                           string             `json:"slug"`
	Name                           string             `json:"name"`
	Description                    *string            `json:"description"`
	Venue                          *string            `json:"venue"`
	Status                         string             `json:"status"`
	IsDefault                      bool               `json:"isDefault"`
	StartsAt                       *string            `json:"startsAt"`
	EndsAt                         *string            `json:"endsAt"`
	Timezone                       string             `json:"timezone"`
	Days                           []string           `json:"days"`
	Capacity                       *int               `json:"capacity"`
	ExpectedAttendance             *int               `json:"expectedAttendance"`
	CashierLocation                *string            `json:"cashierLocation"`
	GoalWindowStart                *string            `json:"goalWindowStart"`
	GoalWindowEnd                  *string            `json:"goalWindowEnd"`
	ExternalQRRequiresConfirmation bool               `json:"externalQrRequiresConfirmation"`
	Today                          *HorsepassEventDay `json:"today"`
	CreatedAt                      string             `json:"createdAt"`
	UpdatedAt                      string             `json:"updatedAt"`
}

type HorsepassEventListItem struct {
	HorsepassEvent
	TicketCount    *int64 `json:"ticketCount"`
	PresentToday   *int64 `json:"presentToday"`
	ValidatedCount *int64 `json:"validatedCount"`
}

type HorsepassTicketCategory struct {
	ID               string  `json:"id"`
	Name             string  `json:"name"`
	Tier             *string `json:"tier"`
	TicketCount      int64   `json:"ticketCount"`
	ActiveTodayCount int64   `json:"activeTodayCount"`
}

type HorsepassHourlyCount struct {
	Hour  int   `json:"hour"`
	Count int64 `json:"count"`
}

type HorsepassCheckinBreakdown struct {
	Present        *int64                 `json:"present"`
	Expected       *int64                 `json:"expected"`
	ArrivalsByHour []HorsepassHourlyCount `json:"arrivalsByHour"`
	PeakHour       *int                   `json:"peakHour"`
	QRShare        *float64               `json:"qrShare"`
	ManualShare    *float64               `json:"manualShare"`
}

type HorsepassMethodCount struct {
	Method string `json:"method"`
	Count  int64  `json:"count"`
}

type HorsepassValidationBreakdown struct {
	Approved  *int64                 `json:"approved"`
	Duplicate *int64                 `json:"duplicate"`
	Revoked   *int64                 `json:"revoked"`
	ByMethod  []HorsepassMethodCount `json:"byMethod"`
}

type HorsepassEventDetail struct {
	Event       HorsepassEvent                `json:"event"`
	Categories  []HorsepassTicketCategory     `json:"categories"`
	Checkins    *HorsepassCheckinBreakdown    `json:"checkins"`
	Validations *HorsepassValidationBreakdown `json:"validations"`
	GeneratedAt *string                       `json:"generatedAt"`
}

type HorsepassMilestone struct {
	ID          string  `json:"id"`
	AmountCents int64   `json:"amountCents"`
	Prize       string  `json:"prize"`
	SortOrder   int     `json:"sortOrder"`
	ReachedAt   *string `json:"reachedAt"`
}

type HorsepassGoalStatus struct {
	EventID     string               `json:"eventId"`
	WindowStart *string              `json:"windowStart"`
	WindowEnd   *string              `json:"windowEnd"`
	PaidCents   int64                `json:"paidCents"`
	PaidOrders  int64                `json:"paidOrders"`
	PaidItems   int64                `json:"paidItems"`
	TargetCents *int64               `json:"targetCents"`
	Milestones  []HorsepassMilestone `json:"milestones"`
	UpdatedAt   string               `json:"updatedAt"`
}

type HorsepassSalesTotals struct {
	PaidCents            *int64 `json:"paidCents"`
	PaidItems            *int64 `json:"paidItems"`
	AwaitingPaymentCount *int64 `json:"awaitingPaymentCount"`
	AwaitingPaymentCents *int64 `json:"awaitingPaymentCents"`
	DirectPaidCents      *int64 `json:"directPaidCents"`
}

type HorsepassOverview struct {
	Integration ServiceStatus              `json:"integration"`
	Event       *HorsepassEvent            `json:"event"`
	Period      *string                    `json:"period"`
	Checkins    *HorsepassCheckinBreakdown `json:"checkins"`
	Sales       *HorsepassSalesTotals      `json:"sales"`
	Goal        *HorsepassGoalStatus       `json:"goal"`
	GeneratedAt *string                    `json:"generatedAt"`
}

type HorsepassValidationRecord struct {
	ID                     string  `json:"id"`
	Outcome                string  `json:"outcome"`
	Method                 string  `json:"method"`
	CreatedAt              string  `json:"createdAt"`
	EventDay               string  `json:"eventDay"`
	EntryPoint             *string `json:"entryPoint"`
	TicketID               string  `json:"ticketId"`
	TicketCategory         *string `json:"ticketCategory"`
	CustomerName           string  `json:"customerName"`
	CustomerDocumentMasked string  `json:"customerDocumentMasked"`
	ValidatedByName        string  `json:"validatedByName"`
}

type HorsepassIncident struct {
	ID             string  `json:"id"`
	Kind           string  `json:"kind"`
	EventDay       string  `json:"eventDay"`
	PersonName     *string `json:"personName"`
	Note           *string `json:"note"`
	EntryPoint     *string `json:"entryPoint"`
	ReportedByName string  `json:"reportedByName"`
	CreatedAt      string  `json:"createdAt"`
}

type HorsepassCredentialerCount struct {
	UserID      string `json:"userId"`
	DisplayName string `json:"displayName"`
	Count       int64  `json:"count"`
}

type HorsepassEntryPointCount struct {
	EntryPoint *string `json:"entryPoint"`
	Count      int64   `json:"count"`
}

type HorsepassIncidentCount struct {
	Kind  string `json:"kind"`
	Count int64  `json:"count"`
}

type HorsepassPrintQueue struct {
	Pending        int64 `json:"pending"`
	Printing       int64 `json:"printing"`
	Failed         int64 `json:"failed"`
	StationsOnline int64 `json:"stationsOnline"`
}

type HorsepassAccreditation struct {
	Integration    ServiceStatus                `json:"integration"`
	Event          *HorsepassEvent              `json:"event"`
	EventDay       *string                      `json:"eventDay"`
	PresentToday   *int64                       `json:"presentToday"`
	Expected       *int64                       `json:"expected"`
	PrintQueue     *HorsepassPrintQueue         `json:"printQueue"`
	ByCredentialer []HorsepassCredentialerCount `json:"byCredentialer"`
	ByEntryPoint   []HorsepassEntryPointCount   `json:"byEntryPoint"`
	ByMethod       []HorsepassMethodCount       `json:"byMethod"`
	Incidents      []HorsepassIncidentCount     `json:"incidents"`
	Recent         []HorsepassValidationRecord  `json:"recent"`
	GeneratedAt    *string                      `json:"generatedAt"`
}

type HorsepassTransaction struct {
	ID                  string  `json:"id"`
	OrderID             string  `json:"orderId"`
	OrderNumber         int64   `json:"orderNumber"`
	OrderStatus         string  `json:"orderStatus"`
	CustomerName        string  `json:"customerName"`
	SellerDisplayName   *string `json:"sellerDisplayName"`
	Method              string  `json:"method"`
	AmountCents         int64   `json:"amountCents"`
	Installments        int     `json:"installments"`
	Acquirer            *string `json:"acquirer"`
	TransactionID       *string `json:"transactionId"`
	PayerName           *string `json:"payerName"`
	PayerDocumentMasked *string `json:"payerDocumentMasked"`
	Reconciliation      string  `json:"reconciliation"`
	ReconciledByName    *string `json:"reconciledByName"`
	ReconciledAt        *string `json:"reconciledAt"`
	ReconciliationNote  *string `json:"reconciliationNote"`
	RejectedAt          *string `json:"rejectedAt"`
	RegisteredByName    string  `json:"registeredByName"`
	CreatedAt           string  `json:"createdAt"`
}

type HorsepassTransactionTotals struct {
	AmountCents             *int64 `json:"amountCents"`
	RegisteredCount         *int64 `json:"registeredCount"`
	CheckedCount            *int64 `json:"checkedCount"`
	DivergentCount          *int64 `json:"divergentCount"`
	BalanceReceivableCents  *int64 `json:"balanceReceivableCents"`
	BalanceReceivableOrders *int64 `json:"balanceReceivableOrders"`
	PendingCents            *int64 `json:"pendingCents"`
	RefundedCents           *int64 `json:"refundedCents"`
}

type HorsepassTransactionsPage struct {
	httpx.Page[HorsepassTransaction]
	Totals *HorsepassTransactionTotals `json:"totals"`
}

type HorsepassEventsQuery struct {
	Page     int
	PageSize int
	Search   string
	Status   string
}

type HorsepassTransactionsQuery struct {
	Page           int
	PageSize       int
	Search         string
	Period         string
	Reconciliation string
	Method         string
}

type HorsepassRemote interface {
	Overview(ctx context.Context) (HorsepassOverview, error)
	Events(ctx context.Context, query HorsepassEventsQuery) (httpx.Page[HorsepassEventListItem], error)
	Event(ctx context.Context, id string) (HorsepassEventDetail, error)
	Accreditation(ctx context.Context) (HorsepassAccreditation, error)
	Transactions(ctx context.Context, query HorsepassTransactionsQuery) (HorsepassTransactionsPage, error)
}

type HorsepassRemoteFactory func(
	ctx context.Context,
	credentials integrations.ProductCredentials,
) (HorsepassRemote, error)

type Horsepass struct {
	store  CredentialStore
	remote HorsepassRemoteFactory
}

func NewHorsepass(store CredentialStore, remote HorsepassRemoteFactory) *Horsepass {
	return &Horsepass{store: store, remote: remote}
}

func (h *Horsepass) ID() string   { return KeyHorsepass }
func (h *Horsepass) Name() string { return horsepassName }

func (h *Horsepass) connect(ctx context.Context) (HorsepassRemote, error) {
	credentials, err := credentialsOf(ctx, h.store, KeyHorsepass)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || h.remote == nil {
		return nil, httpx.IntegrationUnconfigured(horsepassName)
	}
	remote, err := h.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(horsepassName, err)
	}
	return remote, nil
}

func (h *Horsepass) Summary(ctx context.Context) (Summary, error) {
	credentials, err := credentialsOf(ctx, h.store, KeyHorsepass)
	if err != nil {
		return Summary{}, err
	}
	if !credentials.Configured || h.remote == nil {
		return unconfiguredSummary(KeyHorsepass, horsepassDetail), nil
	}
	remote, err := h.remote(ctx, credentials)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(horsepassName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(horsepassName, err)
	}
	return horsepassSummaryOf(overview), nil
}

func horsepassSummaryOf(overview HorsepassOverview) Summary {
	key := KeyHorsepass
	state := overview.Integration.State
	out := Summary{
		Product:      &key,
		Status:       &state,
		StatusDetail: overview.Integration.Detail,
		LastEventAt:  overview.GeneratedAt,
		UpdatedAt:    nowStamp(),
	}
	if overview.Sales != nil && overview.Sales.PaidCents != nil {
		currency := "currency"
		headlineKey := "paidCents"
		headlineLabel := "Vendas confirmadas"
		headlineValue := float64(*overview.Sales.PaidCents)
		unit := "BRL"
		out.Headline = &Metric{
			Key:    &headlineKey,
			Label:  &headlineLabel,
			Value:  &headlineValue,
			Unit:   &unit,
			Format: &currency,
		}
	}
	if overview.Checkins != nil && overview.Checkins.Present != nil {
		out.Metrics = []Metric{
			countMetric("present", "Credenciados hoje", int(*overview.Checkins.Present), "number"),
		}
	}
	return out
}

func (h *Horsepass) Overview(ctx context.Context) (any, error) {
	credentials, err := credentialsOf(ctx, h.store, KeyHorsepass)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || h.remote == nil {
		return HorsepassOverview{
			Integration: unconfiguredStatus(horsepassDetail),
			GeneratedAt: nowStamp(),
		}, nil
	}
	remote, err := h.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(horsepassName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(horsepassName, err)
	}
	return overview, nil
}

func (h *Horsepass) Events(ctx context.Context, query HorsepassEventsQuery) (httpx.Page[HorsepassEventListItem], error) {
	remote, err := h.connect(ctx)
	if err != nil {
		return httpx.Page[HorsepassEventListItem]{}, err
	}
	return remote.Events(ctx, query)
}

func (h *Horsepass) Event(ctx context.Context, id string) (HorsepassEventDetail, error) {
	remote, err := h.connect(ctx)
	if err != nil {
		return HorsepassEventDetail{}, err
	}
	return remote.Event(ctx, id)
}

func (h *Horsepass) Accreditation(ctx context.Context) (HorsepassAccreditation, error) {
	remote, err := h.connect(ctx)
	if err != nil {
		return HorsepassAccreditation{}, err
	}
	return remote.Accreditation(ctx)
}

func (h *Horsepass) Transactions(ctx context.Context, query HorsepassTransactionsQuery) (HorsepassTransactionsPage, error) {
	remote, err := h.connect(ctx)
	if err != nil {
		return HorsepassTransactionsPage{}, err
	}
	return remote.Transactions(ctx, query)
}
