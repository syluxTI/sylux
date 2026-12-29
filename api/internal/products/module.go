package products

import (
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

const maxSearchLength = 200

type Option func(*Module)

func WithAquilesRemote(factory AquilesRemoteFactory) Option {
	return func(m *Module) { m.aquilesRemote = factory }
}

func WithLoopgateRemote(factory LoopgateRemoteFactory) Option {
	return func(m *Module) { m.loopgateRemote = factory }
}

func WithHorsepassRemote(factory HorsepassRemoteFactory) Option {
	return func(m *Module) { m.horsepassRemote = factory }
}

type Module struct {
	credentials     CredentialStore
	session         gin.HandlerFunc
	aquilesRemote   AquilesRemoteFactory
	loopgateRemote  LoopgateRemoteFactory
	horsepassRemote HorsepassRemoteFactory
	registry        *Registry
}

func New(credentials CredentialStore, session gin.HandlerFunc, opts ...Option) *Module {
	module := &Module{credentials: credentials, session: session}
	for _, opt := range opts {
		if opt != nil {
			opt(module)
		}
	}
	module.registry = NewRegistry(
		NewAquiles(credentials, module.aquilesRemote),
		NewLoopgate(credentials, module.loopgateRemote),
		NewHorsepass(credentials, module.horsepassRemote),
	)
	return module
}

func (m *Module) Registry() *Registry { return m.registry }

func (m *Module) Register(r *gin.RouterGroup) {
	catalog := r.Group("/products")
	aquiles := r.Group("/aquiles")
	loopgate := r.Group("/loopgate")
	horsepass := r.Group("/horsepass")

	for _, group := range []*gin.RouterGroup{catalog, aquiles, loopgate, horsepass} {
		if m.session != nil {
			group.Use(m.session)
		}
	}

	catalog.GET("/:product/summary", m.summary)

	aquiles.GET("/overview", m.aquilesOverview)
	aquiles.GET("/accounts", m.aquilesAccounts)
	aquiles.GET("/pipelines", m.aquilesPipelines)
	aquiles.GET("/sync", m.aquilesSync)
	aquiles.POST("/sync", m.aquilesStartSync)

	loopgate.GET("/overview", m.loopgateOverview)
	loopgate.GET("/profiles", m.loopgateProfiles)
	loopgate.GET("/profiles/:id", m.loopgateProfile)
	loopgate.GET("/links", m.loopgateLinks)
	loopgate.GET("/domains", m.loopgateDomains)

	horsepass.GET("/overview", m.horsepassOverview)
	horsepass.GET("/events", m.horsepassEvents)
	horsepass.GET("/events/:id", m.horsepassEvent)
	horsepass.GET("/accreditation", m.horsepassAccreditation)
	horsepass.GET("/transactions", m.horsepassTransactions)
}

func (m *Module) summary(c *gin.Context) {
	adapter, ok := m.registry.Adapter(c.Param("product"))
	if !ok {
		httpx.Fail(c, httpx.NotFound("Produto desconhecido."))
		return
	}
	result, err := adapter.Summary(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) aquilesOverview(c *gin.Context) {
	adapter := m.registry.Aquiles()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Overview(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) aquilesAccounts(c *gin.Context) {
	adapter := m.registry.Aquiles()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}

	page := httpx.ReadPageQuery(c)
	var details []httpx.ErrorDetail

	busca, detail := searchParam(c, "busca")
	appendDetail(&details, detail)
	uf, detail := enumParam(c, "uf", AquilesUFs)
	appendDetail(&details, detail)
	ordenarPor, detail := enumParamDefault(c, "ordenarPor", AquilesOrderings, AquilesOrderings[0])
	appendDetail(&details, detail)
	ordem, detail := enumParamDefault(c, "ordem", AquilesDirections, AquilesDirections[0])
	appendDetail(&details, detail)
	semResponsavel, detail := boolParam(c, "semResponsavel")
	appendDetail(&details, detail)
	etiqueta, detail := searchParam(c, "etiqueta")
	appendDetail(&details, detail)

	if len(details) > 0 {
		httpx.Fail(c, httpx.Validation("Filtros inválidos na consulta de contas.", details...))
		return
	}

	result, err := adapter.Accounts(c.Request.Context(), AquilesAccountQuery{
		Page:           page.Page,
		PageSize:       page.PageSize,
		Busca:          busca,
		UF:             uf,
		Etiqueta:       etiqueta,
		SemResponsavel: semResponsavel,
		OrdenarPor:     ordenarPor,
		Ordem:          ordem,
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) aquilesPipelines(c *gin.Context) {
	adapter := m.registry.Aquiles()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Pipelines(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) aquilesSync(c *gin.Context) {
	adapter := m.registry.Aquiles()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.SyncState(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) aquilesStartSync(c *gin.Context) {
	adapter := m.registry.Aquiles()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.StartSync(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) loopgateOverview(c *gin.Context) {
	adapter := m.registry.Loopgate()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Overview(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) loopgateProfiles(c *gin.Context) {
	adapter := m.registry.Loopgate()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}

	page := httpx.ReadPageQuery(c)
	var details []httpx.ErrorDetail

	search, detail := searchParam(c, "q")
	appendDetail(&details, detail)
	status, detail := enumParam(c, "status", LoopgateProfileFilters)
	appendDetail(&details, detail)

	if len(details) > 0 {
		httpx.Fail(c, httpx.Validation("Filtros inválidos na consulta de perfis.", details...))
		return
	}

	result, err := adapter.Profiles(c.Request.Context(), LoopgateProfileQuery{
		Page:     page.Page,
		PageSize: page.PageSize,
		Search:   search,
		Status:   status,
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) loopgateProfile(c *gin.Context) {
	adapter := m.registry.Loopgate()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	id := strings.TrimSpace(c.Param("id"))
	if id == "" || len(id) > maxSearchLength {
		httpx.Fail(c, httpx.Validation("Identificador de perfil inválido."))
		return
	}
	result, err := adapter.Profile(c.Request.Context(), id)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) loopgateLinks(c *gin.Context) {
	adapter := m.registry.Loopgate()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}

	page := httpx.ReadPageQuery(c)
	var details []httpx.ErrorDetail

	sort, detail := enumParamDefault(c, "sort", LoopgateLinkSorts, LoopgateLinkSorts[0])
	appendDetail(&details, detail)
	direction, detail := enumParamDefault(c, "direction", LoopgateDirections, "desc")
	appendDetail(&details, detail)
	platform, detail := enumParam(c, "platform", LoopgatePlatforms)
	appendDetail(&details, detail)
	active, detail := boolParam(c, "active")
	appendDetail(&details, detail)

	if len(details) > 0 {
		httpx.Fail(c, httpx.Validation("Filtros inválidos na consulta de links.", details...))
		return
	}

	result, err := adapter.Links(c.Request.Context(), LoopgateLinkQuery{
		Page:       page.Page,
		PageSize:   page.PageSize,
		Sort:       sort,
		Direction:  direction,
		Platform:   platform,
		ActiveOnly: active != nil && *active,
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) loopgateDomains(c *gin.Context) {
	adapter := m.registry.Loopgate()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Domains(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) horsepassOverview(c *gin.Context) {
	adapter := m.registry.Horsepass()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Overview(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) horsepassEvents(c *gin.Context) {
	adapter := m.registry.Horsepass()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}

	page := httpx.ReadPageQuery(c)
	var details []httpx.ErrorDetail

	search, detail := searchParam(c, "search")
	appendDetail(&details, detail)
	status, detail := enumParam(c, "status", HorsepassEventStatuses)
	appendDetail(&details, detail)

	if len(details) > 0 {
		httpx.Fail(c, httpx.Validation("Filtros inválidos na consulta de eventos.", details...))
		return
	}

	result, err := adapter.Events(c.Request.Context(), HorsepassEventsQuery{
		Page:     page.Page,
		PageSize: page.PageSize,
		Search:   search,
		Status:   status,
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) horsepassEvent(c *gin.Context) {
	adapter := m.registry.Horsepass()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	id := strings.TrimSpace(c.Param("id"))
	if id == "" || len(id) > maxSearchLength {
		httpx.Fail(c, httpx.Validation("Identificador de evento inválido."))
		return
	}
	result, err := adapter.Event(c.Request.Context(), id)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) horsepassAccreditation(c *gin.Context) {
	adapter := m.registry.Horsepass()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}
	result, err := adapter.Accreditation(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func (m *Module) horsepassTransactions(c *gin.Context) {
	adapter := m.registry.Horsepass()
	if adapter == nil {
		httpx.Fail(c, httpx.NotFound("Produto indisponível nesta instalação."))
		return
	}

	page := httpx.ReadPageQuery(c)
	var details []httpx.ErrorDetail

	search, detail := searchParam(c, "search")
	appendDetail(&details, detail)
	period, detail := enumParamDefault(c, "period", HorsepassReportPeriods, HorsepassReportPeriods[0])
	appendDetail(&details, detail)
	reconciliation, detail := enumParam(c, "reconciliation", HorsepassReconciliations)
	appendDetail(&details, detail)
	method, detail := enumParam(c, "method", HorsepassPaymentMethods)
	appendDetail(&details, detail)

	if len(details) > 0 {
		httpx.Fail(c, httpx.Validation("Filtros inválidos na consulta de transações.", details...))
		return
	}

	result, err := adapter.Transactions(c.Request.Context(), HorsepassTransactionsQuery{
		Page:           page.Page,
		PageSize:       page.PageSize,
		Search:         search,
		Period:         period,
		Reconciliation: reconciliation,
		Method:         method,
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, result)
}

func appendDetail(target *[]httpx.ErrorDetail, detail *httpx.ErrorDetail) {
	if detail == nil {
		return
	}
	*target = append(*target, *detail)
}

func searchParam(c *gin.Context, key string) (string, *httpx.ErrorDetail) {
	value := httpx.QueryTrimmed(c, key)
	if len(value) > maxSearchLength {
		return "", &httpx.ErrorDetail{Field: key, Message: "Texto de busca excede o tamanho aceito."}
	}
	return value, nil
}

func enumParam(c *gin.Context, key string, allowed []string) (string, *httpx.ErrorDetail) {
	value := httpx.QueryTrimmed(c, key)
	if value == "" {
		return "", nil
	}
	for _, candidate := range allowed {
		if candidate == value {
			return value, nil
		}
	}
	return "", &httpx.ErrorDetail{
		Field:   key,
		Message: "Valor fora do conjunto permitido: " + strings.Join(allowed, ", ") + ".",
	}
}

func enumParamDefault(c *gin.Context, key string, allowed []string, fallback string) (string, *httpx.ErrorDetail) {
	value, detail := enumParam(c, key, allowed)
	if detail != nil {
		return "", detail
	}
	if value == "" {
		return fallback, nil
	}
	return value, nil
}

func boolParam(c *gin.Context, key string) (*bool, *httpx.ErrorDetail) {
	raw := httpx.QueryTrimmed(c, key)
	if raw == "" {
		return nil, nil
	}
	parsed, err := strconv.ParseBool(raw)
	if err != nil {
		return nil, &httpx.ErrorDetail{Field: key, Message: "Informe verdadeiro ou falso."}
	}
	return &parsed, nil
}
