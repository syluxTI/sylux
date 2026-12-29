package products

import (
	"context"

	"github.com/syluxTI/sylux-api/internal/httpx"
	"github.com/syluxTI/sylux-api/internal/integrations"
)

const (
	aquilesName   = "AquilesCRM"
	aquilesDetail = "O AquilesCRM não tem credencial registrada nesta instalação."
)

var (
	AquilesOrderings  = []string{"nome", "criadoEm", "atualizadoEm"}
	AquilesDirections = []string{"asc", "desc"}
	AquilesUFs        = []string{
		"AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
		"PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
	}
)

type AquilesUserRef struct {
	ID          string  `json:"id"`
	Nome        string  `json:"nome"`
	Papel       string  `json:"papel"`
	RotuloPapel *string `json:"rotuloPapel"`
	Ativo       bool    `json:"ativo"`
}

type AquilesAccount struct {
	ID                 string          `json:"id"`
	Nome               string          `json:"nome"`
	CNPJ               *string         `json:"cnpj"`
	CNPJFormatado      *string         `json:"cnpjFormatado"`
	Site               *string         `json:"site"`
	Email              *string         `json:"email"`
	Telefone           *string         `json:"telefone"`
	Segmento           *string         `json:"segmento"`
	Cidade             *string         `json:"cidade"`
	UF                 *string         `json:"uf"`
	Responsavel        *AquilesUserRef `json:"responsavel"`
	Etiquetas          []string        `json:"etiquetas"`
	QuantidadeContatos int             `json:"quantidadeContatos"`
	CriadoEm           string          `json:"criadoEm"`
	AtualizadoEm       string          `json:"atualizadoEm"`
}

type AquilesStage struct {
	ID             string   `json:"id"`
	FunilID        string   `json:"funilId"`
	Nome           string   `json:"nome"`
	Chave          *string  `json:"chave"`
	Ordem          int      `json:"ordem"`
	Tipo           string   `json:"tipo"`
	PrazoDias      *int     `json:"prazoDias"`
	Probabilidade  *float64 `json:"probabilidade"`
	NegociosAtuais *int     `json:"negociosAtuais"`
	ValorAtual     *string  `json:"valorAtual"`
	Parados        *int     `json:"parados"`
}

type AquilesPipelineMetrics struct {
	NegociosCriados  int      `json:"negociosCriados"`
	NegociosAbertos  int      `json:"negociosAbertos"`
	NegociosGanhos   int      `json:"negociosGanhos"`
	NegociosPerdidos int      `json:"negociosPerdidos"`
	TaxaDeGanho      *float64 `json:"taxaDeGanho"`
	CicloMedioDias   *float64 `json:"cicloMedioDias"`
	Parados          int      `json:"parados"`
}

type AquilesPipeline struct {
	ID           string                  `json:"id"`
	Nome         string                  `json:"nome"`
	Area         string                  `json:"area"`
	NomeSetor    *string                 `json:"nomeSetor"`
	Descricao    *string                 `json:"descricao"`
	Visibilidade string                  `json:"visibilidade"`
	Base         bool                    `json:"base"`
	Ativo        bool                    `json:"ativo"`
	Ordem        int                     `json:"ordem"`
	Etapas       []AquilesStage          `json:"etapas"`
	Metricas     *AquilesPipelineMetrics `json:"metricas"`
}

type AquilesTimelineEvent struct {
	ID            string  `json:"id"`
	Acao          string  `json:"acao"`
	Entidade      string  `json:"entidade"`
	EntidadeID    *string `json:"entidadeId"`
	Resumo        string  `json:"resumo"`
	TipoAtor      string  `json:"tipoAtor"`
	AtorDescricao *string `json:"atorDescricao"`
	CriadoEm      string  `json:"criadoEm"`
}

type AquilesCounts struct {
	Contatos            int `json:"contatos"`
	Empresas            int `json:"empresas"`
	NegociosAbertos     int `json:"negociosAbertos"`
	NegociosGanhos      int `json:"negociosGanhos"`
	NegociosPerdidos    int `json:"negociosPerdidos"`
	AtividadesPendentes int `json:"atividadesPendentes"`
	FunisAtivos         int `json:"funisAtivos"`
	UsuariosAtivos      int `json:"usuariosAtivos"`
}

type AquilesOverview struct {
	Integracao            ServiceStatus          `json:"integracao"`
	Situacao              *string                `json:"situacao"`
	Instancia             *string                `json:"instancia"`
	Versao                *string                `json:"versao"`
	Contagens             *AquilesCounts         `json:"contagens"`
	UltimaSincronizacaoEm *string                `json:"ultimaSincronizacaoEm"`
	Recentes              []AquilesTimelineEvent `json:"recentes"`
}

type AquilesQueue struct {
	Nome                     string `json:"nome"`
	Pendentes                int    `json:"pendentes"`
	Ativas                   int    `json:"ativas"`
	FalhasRecentes           int    `json:"falhasRecentes"`
	MaisAntigaParadaSegundos *int   `json:"maisAntigaParadaSegundos"`
	Travada                  bool   `json:"travada"`
}

type AquilesInboundSummary struct {
	Total24h                int     `json:"total24h"`
	Erros24h                int     `json:"erros24h"`
	UltimoRecebimentoEm     *string `json:"ultimoRecebimentoEm"`
	AguardandoProcessamento int     `json:"aguardandoProcessamento"`
}

type AquilesOutboundSummary struct {
	Pendentes                   int     `json:"pendentes"`
	Falhas                      int     `json:"falhas"`
	Entregues24h                int     `json:"entregues24h"`
	ProximaTentativaEm          *string `json:"proximaTentativaEm"`
	FalhasConsecutivas          int     `json:"falhasConsecutivas"`
	DesativadoAutomaticamenteEm *string `json:"desativadoAutomaticamenteEm"`
}

type AquilesSyncError struct {
	ID       string `json:"id"`
	Contexto string `json:"contexto"`
	Mensagem string `json:"mensagem"`
	CriadoEm string `json:"criadoEm"`
}

type AquilesSyncState struct {
	Estado           string                 `json:"estado"`
	UltimaExecucaoEm *string                `json:"ultimaExecucaoEm"`
	UltimaDuracaoMs  *int                   `json:"ultimaDuracaoMs"`
	CorrelationID    *string                `json:"correlationId"`
	Entrada          AquilesInboundSummary  `json:"entrada"`
	Saida            AquilesOutboundSummary `json:"saida"`
	Filas            []AquilesQueue         `json:"filas"`
	Erros            []AquilesSyncError     `json:"erros"`
}

type AquilesSyncRun struct {
	Estado        string  `json:"estado"`
	AceitoEm      string  `json:"aceitoEm"`
	CorrelationID *string `json:"correlationId"`
}

type AquilesAccountQuery struct {
	Page           int
	PageSize       int
	Busca          string
	UF             string
	Etiqueta       string
	SemResponsavel *bool
	OrdenarPor     string
	Ordem          string
}

type AquilesRemote interface {
	Overview(ctx context.Context) (AquilesOverview, error)
	Accounts(ctx context.Context, query AquilesAccountQuery) (httpx.Page[AquilesAccount], error)
	Pipelines(ctx context.Context) ([]AquilesPipeline, error)
	SyncState(ctx context.Context) (AquilesSyncState, error)
	StartSync(ctx context.Context) (AquilesSyncRun, error)
}

type AquilesRemoteFactory func(
	ctx context.Context,
	credentials integrations.ProductCredentials,
) (AquilesRemote, error)

type Aquiles struct {
	store  CredentialStore
	remote AquilesRemoteFactory
}

func NewAquiles(store CredentialStore, remote AquilesRemoteFactory) *Aquiles {
	return &Aquiles{store: store, remote: remote}
}

func (a *Aquiles) ID() string   { return KeyAquiles }
func (a *Aquiles) Name() string { return aquilesName }

func (a *Aquiles) connect(ctx context.Context) (AquilesRemote, error) {
	credentials, err := credentialsOf(ctx, a.store, KeyAquiles)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || a.remote == nil {
		return nil, httpx.IntegrationUnconfigured(aquilesName)
	}
	remote, err := a.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(aquilesName, err)
	}
	return remote, nil
}

func (a *Aquiles) Summary(ctx context.Context) (Summary, error) {
	credentials, err := credentialsOf(ctx, a.store, KeyAquiles)
	if err != nil {
		return Summary{}, err
	}
	if !credentials.Configured || a.remote == nil {
		return unconfiguredSummary(KeyAquiles, aquilesDetail), nil
	}
	remote, err := a.remote(ctx, credentials)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(aquilesName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return Summary{}, httpx.IntegrationUnreachable(aquilesName, err)
	}
	return aquilesSummaryOf(overview), nil
}

func aquilesSummaryOf(overview AquilesOverview) Summary {
	key := KeyAquiles
	state := overview.Integracao.State
	out := Summary{
		Product:     &key,
		Status:      &state,
		UpdatedAt:   nowStamp(),
		LastEventAt: overview.UltimaSincronizacaoEm,
	}
	out.StatusDetail = overview.Integracao.Detail
	if overview.Contagens == nil {
		return out
	}
	format := "number"
	headlineKey := "negociosAbertos"
	headlineLabel := "Negócios abertos"
	headlineValue := float64(overview.Contagens.NegociosAbertos)
	out.Headline = &Metric{
		Key:    &headlineKey,
		Label:  &headlineLabel,
		Value:  &headlineValue,
		Format: &format,
	}
	out.Metrics = []Metric{
		countMetric("contatos", "Contatos", overview.Contagens.Contatos, format),
		countMetric("empresas", "Empresas", overview.Contagens.Empresas, format),
		countMetric("funisAtivos", "Funis ativos", overview.Contagens.FunisAtivos, format),
	}
	return out
}

func countMetric(key, label string, value int, format string) Metric {
	metricKey := key
	metricLabel := label
	metricValue := float64(value)
	metricFormat := format
	return Metric{Key: &metricKey, Label: &metricLabel, Value: &metricValue, Format: &metricFormat}
}

func (a *Aquiles) Overview(ctx context.Context) (any, error) {
	credentials, err := credentialsOf(ctx, a.store, KeyAquiles)
	if err != nil {
		return nil, err
	}
	if !credentials.Configured || a.remote == nil {
		return AquilesOverview{
			Integracao: unconfiguredStatus(aquilesDetail),
			Recentes:   []AquilesTimelineEvent{},
		}, nil
	}
	remote, err := a.remote(ctx, credentials)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(aquilesName, err)
	}
	overview, err := remote.Overview(ctx)
	if err != nil {
		return nil, httpx.IntegrationUnreachable(aquilesName, err)
	}
	return overview, nil
}

func (a *Aquiles) Accounts(ctx context.Context, query AquilesAccountQuery) (httpx.Page[AquilesAccount], error) {
	remote, err := a.connect(ctx)
	if err != nil {
		return httpx.Page[AquilesAccount]{}, err
	}
	return remote.Accounts(ctx, query)
}

func (a *Aquiles) Pipelines(ctx context.Context) ([]AquilesPipeline, error) {
	remote, err := a.connect(ctx)
	if err != nil {
		return nil, err
	}
	return remote.Pipelines(ctx)
}

func (a *Aquiles) SyncState(ctx context.Context) (AquilesSyncState, error) {
	remote, err := a.connect(ctx)
	if err != nil {
		return AquilesSyncState{}, err
	}
	return remote.SyncState(ctx)
}

func (a *Aquiles) StartSync(ctx context.Context) (AquilesSyncRun, error) {
	remote, err := a.connect(ctx)
	if err != nil {
		return AquilesSyncRun{}, err
	}
	return remote.StartSync(ctx)
}
