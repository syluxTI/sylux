package audit

import "time"

type Product string

const (
	ProductAquiles   Product = "aquiles"
	ProductLoopgate  Product = "loopgate"
	ProductHorsepass Product = "horsepass"
	ProductSylux     Product = "sylux"
)

type Result string

const (
	ResultSuccess Result = "success"
	ResultFailure Result = "failure"
	ResultPartial Result = "partial"
)

type OutboxStatus string

const (
	OutboxPending    OutboxStatus = "pending"
	OutboxProcessing OutboxStatus = "processing"
	OutboxPublished  OutboxStatus = "published"
	OutboxFailed     OutboxStatus = "failed"
)

var (
	allProducts = []Product{ProductAquiles, ProductLoopgate, ProductHorsepass, ProductSylux}
	allResults  = []Result{ResultSuccess, ResultFailure, ResultPartial}
	allStatuses = []OutboxStatus{OutboxPending, OutboxProcessing, OutboxPublished, OutboxFailed}
)

func Products() []Product {
	out := make([]Product, len(allProducts))
	copy(out, allProducts)
	return out
}

func Results() []Result {
	out := make([]Result, len(allResults))
	copy(out, allResults)
	return out
}

func OutboxStatuses() []OutboxStatus {
	out := make([]OutboxStatus, len(allStatuses))
	copy(out, allStatuses)
	return out
}

func ValidProduct(value Product) bool {
	for _, item := range allProducts {
		if item == value {
			return true
		}
	}
	return false
}

func ValidResult(value Result) bool {
	for _, item := range allResults {
		if item == value {
			return true
		}
	}
	return false
}

func ValidOutboxStatus(value OutboxStatus) bool {
	for _, item := range allStatuses {
		if item == value {
			return true
		}
	}
	return false
}

func ParseProduct(raw string) (Product, bool) {
	value := Product(raw)
	return value, ValidProduct(value)
}

func ParseResult(raw string) (Result, bool) {
	value := Result(raw)
	return value, ValidResult(value)
}

func ParseOutboxStatus(raw string) (OutboxStatus, bool) {
	value := OutboxStatus(raw)
	return value, ValidOutboxStatus(value)
}

type Event struct {
	ID            string         `json:"id"`
	Product       Product        `json:"product"`
	EventType     string         `json:"eventType"`
	EntityID      string         `json:"entityId"`
	EntityType    string         `json:"entityType"`
	Actor         string         `json:"actor"`
	OccurredAt    time.Time      `json:"occurredAt"`
	CorrelationID string         `json:"correlationId"`
	Result        Result         `json:"result"`
	Metadata      map[string]any `json:"metadata"`
}

type EventDetail struct {
	Event
	Before map[string]any `json:"before"`
	After  map[string]any `json:"after"`
}

type OutboxEntry struct {
	ID            string       `json:"id"`
	EventID       string       `json:"eventId"`
	Product       Product      `json:"product"`
	EventType     string       `json:"eventType"`
	Status        OutboxStatus `json:"status"`
	Attempts      int          `json:"attempts"`
	CreatedAt     time.Time    `json:"createdAt"`
	LastAttemptAt *time.Time   `json:"lastAttemptAt"`
	LastError     *string      `json:"lastError"`
}
